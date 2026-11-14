"use client";
// Các gói của ví hiện tại, mỗi gói là một tấm vé có đóng dấu trạng thái. Có nút đòi tiền khi tìm thấy chỗ kẹt hợp lệ.
import { useState } from "react";
import { coverAbi } from "@/lib/coverAbi";
import { COVER_ADDRESS, PAYOUT_MULTIPLE } from "@/lib/config";
import { clock, dur, mmss, remaining, ticket, usdc } from "@/lib/format";
import { fetchProofHeaders } from "@/lib/header";
import { shortError, useMarkets, usePolicies, useTx, type Market, type Policy } from "@/lib/hooks";
import { claimableEvents, type BlockTime, type Gap } from "@/lib/pulse";
import { useToast } from "@/lib/toast";
import { useGate } from "./Gate";

type Props = { gaps: Gap[]; tip: BlockTime | null; now: number; freshFirst: boolean; ready: boolean };

export function Tickets({ gaps, tip, now, freshFirst, ready }: Props) {
  const gate = useGate();
  const { markets } = useMarkets();
  const { policies, loading, refetch } = usePolicies(gate.address);
  const claimTx = useTx("Claim cover");
  const toast = useToast();
  const [proofFor, setProofFor] = useState<number | null>(null);

  async function claim(p: Policy, ev: Gap) {
    setProofFor(p.id);
    const payout = p.stake * PAYOUT_MULTIPLE;
    try {
      toast.show({ kind: "wait", title: `Claim ${ticket(p.id)}: building the proof`, body: `Reading blocks #${ev.block} and #${ev.block + 1} from the chain.` }, 9000 + p.id);
      const { headerN, headerN1 } = await fetchProofHeaders(ev.block);
      toast.close(9000 + p.id);
      const hash = await claimTx.send(
        { address: COVER_ADDRESS, abi: coverAbi, functionName: "claim", args: [BigInt(p.id), headerN, headerN1] },
        `${usdc(payout)} USDC was paid to your wallet.`,
      );
      if (hash) await refetch();
    } catch (e) {
      toast.show({ kind: "error", title: `Claim ${ticket(p.id)}: proof failed`, body: shortError(e) }, 9000 + p.id);
    } finally {
      setProofFor(null);
    }
  }

  return (
    <section className="board" aria-labelledby="tickets-title">
      <div className="board-head">
        <h2 id="tickets-title">My tickets</h2>
        {gate.address && <span className="small muted">{policies.length} on this wallet</span>}
      </div>
      <div className="board-body">
        {!gate.address ? (
          <p className="empty" style={{ padding: "var(--s5) 0" }}>Connect a wallet to see your tickets.</p>
        ) : loading ? (
          <p className="empty" style={{ padding: "var(--s5) 0" }}>Reading your tickets…</p>
        ) : policies.length === 0 ? (
          <p className="empty" style={{ padding: "var(--s5) 0" }}>No tickets yet. Buy cover at the desk above.</p>
        ) : (
          policies.map((p, idx) => {
            const m: Market | undefined = markets.find((x) => x.id === p.marketId);
            if (!m) return null;
            const payout = p.stake * PAYOUT_MULTIPLE;
            const events = ready ? claimableEvents(gaps, { startBlock: p.startBlock, end: p.end }, m.thresholdSec) : [];
            const ev = events[0];
            const notStarted = tip ? tip[0] < p.startBlock : false;
            let stamp = "valid";
            let label = "Valid";
            if (p.claimed) { stamp = "paid"; label = "Paid"; }
            else if (ev) { stamp = "claimable"; label = "Claim now"; }
            else if (now >= p.end) { stamp = "expired"; label = "Expired"; }
            else if (notStarted) { stamp = "soon"; label = "Starting"; }
            return (
              <article key={p.id} className={`ticket ${idx === 0 && freshFirst ? "fresh" : ""}`} aria-label={`Ticket ${ticket(p.id)}`}>
                <div className="ticket-main">
                  <div className="ticket-no">{ticket(p.id)}</div>
                  <p style={{ fontWeight: 600, marginTop: 4 }}>
                    Stall above {mmss(m.thresholdSec)} · {dur(m.durationSec)}
                  </p>
                  <p className="num" style={{ fontWeight: 600 }}>Paid {usdc(p.stake)} USDC · pays {usdc(payout)} USDC</p>
                  <p className="small muted num">
                    From block #{p.startBlock.toLocaleString("en-US")} · {now < p.end ? `ends in ${remaining(p.end, now)}` : `ended ${clock(p.end, false)}`}
                  </p>
                  {ev && !p.claimed && (
                    <p className="small" style={{ marginTop: 6, color: "var(--red)", fontWeight: 600 }}>
                      Stall found: blocks #{ev.block.toLocaleString("en-US")} to #{(ev.block + 1).toLocaleString("en-US")}, gap {mmss(ev.gap)}.
                    </p>
                  )}
                </div>
                <div className="ticket-stub">
                  <span className={`stamp ${stamp}`}>{label}</span>
                  {ev && !p.claimed && (
                    <button className="btn small" disabled={proofFor !== null || claimTx.state.status === "signing" || claimTx.state.status === "pending"} onClick={() => claim(p, ev)}>
                      {proofFor === p.id ? "Building proof…" : `Claim ${usdc(payout)} USDC`}
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
