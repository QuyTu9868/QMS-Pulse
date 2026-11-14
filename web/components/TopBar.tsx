"use client";
// Dải vàng trên cùng: tên, các mục, trạng thái mạng, nút ví
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import { appChain } from "@/lib/config";

export function TopBar({ nav = false }: { nav?: boolean }) {
  const path = usePathname();
  const { isConnected, chainId } = useAccount(); // chainId của VÍ (useChainId chỉ nhớ mạng đã cấu hình nên không báo sai mạng)
  const right = isConnected && chainId === appChain.id;
  return (
    <header className="topbar">
      <Link href="/" className="wordmark">
        QMS Pulse <span>testnet</span>
      </Link>
      {nav && (
        <nav className="tabs" aria-label="Sections">
          <Link href="/app" aria-current={path === "/app" ? "page" : undefined}>Timetable</Link>
          <Link href="/app/pool" aria-current={path === "/app/pool" ? "page" : undefined}>Pool</Link>
        </nav>
      )}
      <div className="spacer" />
      <div className="netstatus" aria-live="polite">
        <i className={`dot ${right ? "" : "off"}`} aria-hidden />
        {!isConnected ? "Wallet not connected" : right ? appChain.name : "Wrong network"}
      </div>
      <ConnectButton chainStatus="none" showBalance={false} accountStatus="address" />
    </header>
  );
}
