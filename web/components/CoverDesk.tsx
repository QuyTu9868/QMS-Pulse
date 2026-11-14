"use client";
// Quầy bán gói: chọn thị trường, nhập số tiền mua, trả gấp đôi nếu chain kẹt.
// Thứ tự bắt buộc: kết nối ví, approve USDC, rồi mới mua.
import { useState } from "react";
import { erc20Abi, parseAbi, parseUnits } from "viem";
import { coverAbi } from "@/lib/coverAbi";
import { COVER_ADDRESS, PAYOUT_MULTIPLE, USDC_ADDRESS, USDC_DECIMALS } from "@/lib/config";
import { dur, mmss, usdc } from "@/lib/format";
import { useLimits, useMarkets, useTx, useUsdc, type Market } from "@/lib/hooks";
import { useGate } from "./Gate";
import { Steps, stepFromTx } from "./Steps";

const faucetAbi = parseAbi(["function faucet()"]); // token test cho ai cũng nhận 10 token miễn phí

export function CoverDesk({ onBought }: { onBought: () => void }) {
  const { markets, loading, error } = useMarkets();
  const limits = useLimits();
  const gate = useGate();
  const wallet = useUsdc(gate.address);
  const [sel, setSel] = useState<number | null>(null);
  const [amount, setAmount] = useState("1");
  const approveTx = useTx("Approve USDC");
  const buyTx = useTx("Buy cover");
  const faucetTx = useTx("Get test USDC");

  const market: Market | undefined = markets.find((m) => m.id === sel);

  let stake = 0n;
  try {
    stake = parseUnits(amount || "0", USDC_DECIMALS);
  } catch {
    stake = 0n;
  }
  const payout = stake * PAYOUT_MULTIPLE;

  // Lý do không mua được (nếu có), nói rõ cách xử lý
  let blocker: string | null = null;
  if (market) {
    if (!market.active) blocker = "This market is not on sale.";
    else if (stake < limits.minStake) blocker = `The smallest amount is ${usdc(limits.minStake)} USDC.`;
    else if (stake > limits.maxStake) blocker = `The largest amount is ${usdc(limits.maxStake)} USDC.`;
    else if (stake > limits.maxBuyable) blocker = limits.maxBuyable < limits.minStake ? (limits.pot < limits.minStake ? "The pot is empty. Cover goes on sale once the owner adds USDC to the contract." : "The pot is full right now, so no new cover can be sold.") : `The pot can only back up to ${usdc(limits.maxBuyable)} USDC more right now.`;
    else if (gate.ready && wallet.balance < stake) blocker = `You hold ${usdc(wallet.balance)} USDC.`;
  }
  const approved = !!market && stake > 0n && wallet.allowance >= stake;
  const busy = (s: string) => s === "signing" || s === "pending";

  async function approve() {
    const ok = await approveTx.send(
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: "approve", args: [COVER_ADDRESS, stake] },
      "The desk can now take your payment. Next: buy the cover.",
    );
    if (ok) await wallet.refetch();
  }

  async function getFunds() {
    const ok = await faucetTx.send({ address: USDC_ADDRESS, abi: faucetAbi, functionName: "faucet" }, "10 test USDC were added to your wallet.");
    if (ok) await wallet.refetch();
  }

  async function buy() {
    if (!market) return;
    const ok = await buyTx.send(
      { address: COVER_ADDRESS, abi: coverAbi, functionName: "buyCover", args: [BigInt(market.id), stake] },
      "Your ticket is in My tickets. Cover starts 3 blocks from now.",
    );
    if (ok) {
      await Promise.all([wallet.refetch(), limits.refetch()]);
      setSel(null);
      approveTx.reset();
      buyTx.reset();
      onBought();
    }
  }

  return (
    <section className="board" aria-labelledby="desk-title">
      <div className="board-head">
        <h2 id="desk-title">Cover desk</h2>
        <span className="small muted">Pays double if two blocks are further apart than the threshold</span>
      </div>

      {error ? (
        <p className="notice err" style={{ margin: 16 }}>Could not read the cover contract. Check the network and contract address.</p>
      ) : loading ? (
        <p className="empty">Reading markets…</p>
      ) : markets.length === 0 ? (
        <p className="empty">No markets are on sale yet.</p>
      ) : (
        <div className="scroll-x">
          <table className="market-table">
            <thead>
              <tr>
                <th>Stall above</th>
                <th>Covers</th>
                <th className="r">Pays</th>
                <th aria-label="Buy" />
              </tr>
            </thead>
            <tbody>
              {markets.map((m) => (
                <tr key={m.id} style={sel === m.id ? { background: "var(--yellow)" } : undefined}>
                  <td className="num c-stall" style={{ fontWeight: 600 }}>{mmss(m.thresholdSec)}{m.thresholdSec < 60 ? " (demo)" : ""}</td>
                  <td className="num c-covers" data-label="Covers">{dur(m.durationSec)}</td>
                  <td className="r num c-pays" data-label="Pays" style={{ fontWeight: 600 }}>{Number(PAYOUT_MULTIPLE)}x your amount</td>
                  <td className="r c-buy">
                    <button className="btn small" disabled={!m.active} aria-pressed={sel === m.id} onClick={() => { setSel(sel === m.id ? null : m.id); approveTx.reset(); buyTx.reset(); }}>
                      {m.active ? (sel === m.id ? "Close" : "Buy") : "Off sale"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && markets.length > 0 && (
        <p className="small muted num" style={{ padding: "var(--s2) var(--s4) var(--s3)", borderTop: "1px solid var(--rule)" }}>
          The pot holds {usdc(limits.pot)} USDC. You can buy {usdc(limits.minStake)} to {usdc(limits.maxStake)} USDC of cover per ticket. The USDC here is a free test token, not money.
        </p>
      )}

      {market && (
        <div className="board-body" style={{ borderTop: "2px solid var(--ink)" }}>
          <div className="field">
            <label htmlFor="stake">Amount to pay, USDC</label>
            <input id="stake" type="number" step="0.01" min="0" value={amount} onChange={(e) => { setAmount(e.target.value); approveTx.reset(); }} />
          </div>
          <div className="seg" role="group" aria-label="Quick amounts" style={{ marginTop: "var(--s2)" }}>
            {[limits.minStake, limits.maxStake / 2n, limits.maxStake].filter((v, i, a) => v > 0n && a.indexOf(v) === i).map((v) => (
              <button key={v.toString()} aria-pressed={stake === v} onClick={() => setAmount(usdc(v))}>{usdc(v)}</button>
            ))}
          </div>
          {stake > 0n && (
            <p style={{ fontWeight: 600, margin: "var(--s3) 0 0" }} className="num">
              You pay {usdc(stake)} USDC. If two blocks are more than {mmss(market.thresholdSec)} apart within {dur(market.durationSec)}, you receive {usdc(payout)} USDC.
            </p>
          )}
          <p className="small muted" style={{ margin: "4px 0 var(--s3)" }}>
            Cover starts 3 blocks after you buy, about 35 seconds. It is not tied to your own transactions: it follows the chain. If the chain runs on time you lose the amount you paid.
          </p>
          <Steps
            steps={[
              { label: "Connect your wallet on the right network", status: gate.ready ? "done" : "current" },
              { label: `Allow the desk to take ${usdc(stake)} USDC`, ...stepFromTx(approveTx.state, approved, gate.ready && !approved) },
              { label: `Buy the cover for ${usdc(stake)} USDC`, ...stepFromTx(buyTx.state, false, gate.ready && approved) },
            ]}
          />
          {gate.ready && (
            <div className="actions" style={{ marginTop: "var(--s2)" }}>
              <span className="small muted num">Your USDC: {usdc(wallet.balance)}</span>
              <button className="btn ghost small" disabled={busy(faucetTx.state.status)} onClick={getFunds}>
                {faucetTx.state.status === "signing" ? "Confirm in wallet…" : faucetTx.state.status === "pending" ? "Waiting for blocks…" : "Get 10 test USDC"}
              </button>
            </div>
          )}
          {blocker && <p className="notice err">{blocker}</p>}
          <div className="actions" style={{ marginTop: "var(--s3)" }}>
            {gate.blocker ??
              (!approved ? (
                <button className="btn" disabled={!!blocker || busy(approveTx.state.status)} onClick={approve}>
                  {approveTx.state.status === "signing" ? "Confirm in wallet…" : approveTx.state.status === "pending" ? "Waiting for blocks…" : `Approve ${usdc(stake)} USDC`}
                </button>
              ) : (
                <button className="btn" disabled={!!blocker || busy(buyTx.state.status)} onClick={buy}>
                  {buyTx.state.status === "signing" ? "Confirm in wallet…" : buyTx.state.status === "pending" ? "Waiting for blocks…" : "Buy cover"}
                </button>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}
