"use client";
// Khung chung cho /app: chưa kết nối ví thì đưa về trang giới thiệu
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { TopBar } from "@/components/TopBar";
import { COVER_ADDRESS, SKIP_WALLET_GUARD } from "@/lib/config";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { status } = useAccount();
  const router = useRouter();

  // Chỉ chuyển trang khi chắc chắn chưa kết nối (bỏ qua lúc ví đang tự kết nối lại)
  useEffect(() => {
    if (!SKIP_WALLET_GUARD && status === "disconnected") router.replace("/");
  }, [status, router]);

  const waiting = !SKIP_WALLET_GUARD && status !== "connected";
  return (
    <>
      <TopBar />
      {waiting ? (
        <p className="empty">Connecting to your wallet…</p>
      ) : !COVER_ADDRESS ? (
        <p className="notice err" style={{ margin: 24 }}>The cover contract address is not set. Add NEXT_PUBLIC_COVER_ADDRESS to .env.local.</p>
      ) : (
        children
      )}
    </>
  );
}
