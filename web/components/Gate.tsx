"use client";
// Xử lý điều kiện trước: phải kết nối ví và đúng mạng rồi mới hiện nút hành động chính.
import { useAccount, useSwitchChain } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { appChain } from "@/lib/config";

export function useGate() {
  const { isConnected, address, chainId } = useAccount(); // chainId thật của ví
  const { switchChain, isPending } = useSwitchChain();
  const { openConnectModal } = useConnectModal();
  const rightChain = chainId === appChain.id;

  // Trả về nút điều kiện trước, hoặc null nếu đã sẵn sàng
  const blocker = !isConnected ? (
    <button className="btn primary" onClick={() => openConnectModal?.()}>Connect wallet</button>
  ) : !rightChain ? (
    <button className="btn primary" disabled={isPending} onClick={() => switchChain({ chainId: appChain.id })}>
      {isPending ? "Switching…" : `Switch to ${appChain.name}`}
    </button>
  ) : null;

  return { ready: isConnected && rightChain, address, blocker };
}
