"use client";
// Bọc app bằng wagmi + React Query + RainbowKit + thông báo giao dịch
import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, getDefaultConfig, lightTheme } from "@rainbow-me/rainbowkit";
import { injectedWallet, metaMaskWallet, rabbyWallet } from "@rainbow-me/rainbowkit/wallets";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { appChain, WALLETCONNECT_PROJECT_ID } from "@/lib/config";
import { ToastProvider } from "@/lib/toast";

const config = getDefaultConfig({
  appName: "QMS Pulse",
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: [appChain],
  // Chỉ ví trình duyệt, bỏ Base Account (xem next.config.ts)
  wallets: [{ groupName: "Browser wallets", wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }],
  ssr: true,
});

const queryClient = new QueryClient();

// Ví theo palette của app: mực đen trên giấy kem, góc vuông
const theme = lightTheme({ accentColor: "#16140f", accentColorForeground: "#f6f1de", borderRadius: "none", fontStack: "system" });

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={theme} initialChain={appChain}>
          <ToastProvider>{children}</ToastProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
