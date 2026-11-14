"use client";
// Trang giới thiệu. Kết nối ví xong thì tự chuyển sang màn hình thao tác (/app).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { TopBar } from "@/components/TopBar";
import { statusOf } from "@/components/BlockClock";
import { FAUCET_URL } from "@/lib/config";
import { clock, mmss } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { latestBlock, type BlockTime } from "@/lib/pulse";

/** Bảng chuyến sống: block mới nhất của QMS vừa ra cách đây bao lâu */
function LiveBoard() {
  const now = useNow();
  const [tip, setTip] = useState<BlockTime | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => latestBlock().then((t) => alive && setTip(t)).catch(() => {});
    read();
    const id = setInterval(read, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  const age = tip ? Math.max(0, now - tip[1]) : null;
  const st = statusOf(age);
  return (
    <section className="board" aria-label="Live chain status">
      <div className="clock" style={{ gridTemplateColumns: "auto 1fr" }}>
        <div className="clock-age">
          {age === null ? "--" : age < 100 ? age : mmss(age)}
          <small>{age !== null && age >= 100 ? "min" : "s"}</small>
        </div>
        <div className="clock-meta">
          <div className={`status-word ${st.key}`} style={{ display: "inline-block", fontSize: 28 }} role="status">{st.label}</div>
          <div className="muted" style={{ marginTop: 8 }}>{tip ? `since block #${tip[0].toLocaleString("en-US")} at ${clock(tip[1])}` : "Reading the QMS chain"}</div>
        </div>
      </div>
      <div style={{ borderTop: "2px solid var(--ink)", padding: "var(--s3) var(--s4)" }}>
        <p className="small muted" style={{ marginBottom: "var(--s2)" }}>Example ticket, not yours</p>
        <div className="ticket">
          <div className="ticket-main">
            <div className="ticket-no">T-0001</div>
            <p style={{ fontWeight: 600, marginTop: 4 }}>Stall above 1:00 · 1 h</p>
            <p className="small muted">Paid 1 USDC · pays 2 USDC. Starts 3 blocks after purchase.</p>
          </div>
          <div className="ticket-stub"><span className="stamp valid">Valid</span></div>
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  const { isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const router = useRouter();

  useEffect(() => {
    if (isConnected) router.push("/app");
  }, [isConnected, router]);

  const connect = () => openConnectModal?.();

  return (
    <>
      <TopBar />
      <main className="landing">
        <section className="hero">
          <div>
            <h1>Delay cover for the QMS chain.</h1>
            <p className="lede">
              QMS makes a block about every 12 seconds, but not evenly. When two blocks are far apart, everything on the chain waits.
              QMS Pulse shows you that rhythm live, and pays you if the chain stalls while you hold a ticket.
            </p>
            <div className="actions">
              <button className="btn" onClick={connect}>Connect wallet to start</button>
            </div>
            <p className="small muted" style={{ marginTop: "var(--s3)" }}>QMS testnet. One wallet is enough to try everything.</p>
          </div>
          <LiveBoard />
        </section>

        <section className="l-band">
          <h2>How a ticket works</h2>
          <div className="scroll-x">
            <table>
              <thead>
                <tr><th>Step</th><th>You</th><th>The contract</th></tr>
              </thead>
              <tbody>
                <tr><td style={{ fontWeight: 600 }}>Buy</td><td>Pay 0.1 to 1 USDC for 1 hour of cover.</td><td>Sets aside double your payment from its pot. Cover starts 3 blocks later.</td></tr>
                <tr><td style={{ fontWeight: 600 }}>Wait</td><td>Do whatever you were doing.</td><td>Nothing. It only matters if two blocks are more than 60 seconds apart.</td></tr>
                <tr><td style={{ fontWeight: 600 }}>Claim</td><td>Press Claim when a stall shows on your ticket.</td><td>Checks the two block headers against the chain&apos;s own block hashes, then pays you double what you paid. No oracle and no judge.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="l-band split">
          <div>
            <h2>Read this before you trust it</h2>
            <p>
              A ticket pays for a stall of the chain, not for your own slow transaction. If the chain runs on time you lose the premium, like cover for a flight that left on time.
            </p>
            <p>
              Block times are written by whoever makes the block, and the QMS team runs all miners on the testnet today. That is why the main market only pays above 60 seconds,
              far beyond the roughly 15 seconds a producer can bend a timestamp. A 40 second demo market exists for testing and pays often. Doubling your money is a fair deal only when stalls are common: the 60 second market rarely pays, the 40 second demo market often does.
            </p>
            <p>Everything here is testnet money. The chain resets in early December, and the contract will be deployed again.</p>
          </div>
          <div>
            <h2>Before you start</h2>
            <ul className="checklist">
              <li>A browser wallet such as MetaMask or Rabby</li>
              <li>QMS testnet, chain ID <span className="num">19480</span></li>
              <li>QMS for gas from the <a href={FAUCET_URL} target="_blank" rel="noreferrer">QMS faucet</a></li>
              <li>Test USDC: one button inside the app gives you 10 for free</li>
            </ul>
            <button className="btn" onClick={connect} style={{ marginTop: "var(--s4)" }}>Connect wallet</button>
          </div>
        </section>
      </main>
      <footer className="foot small muted">QMS Pulse · testnet prototype · no real funds</footer>
    </>
  );
}
