// Cấu hình chain và địa chỉ contract. Chọn chain bằng NEXT_PUBLIC_CHAIN = "qms" (mặc định) hoặc "local".
import { defineChain, type Address } from "viem";
import { hardhat } from "viem/chains";

export const qmsTestnet = defineChain({
  id: 19480,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.qms.finance"] } },
  blockExplorers: { default: { name: "QMS Explorer", url: "https://testnet.qmsscan.io" } },
  testnet: true,
});

const useLocal = process.env.NEXT_PUBLIC_CHAIN === "local";

export const appChain = useLocal ? hardhat : qmsTestnet;

// QMS chưa có "finalized" nên chờ 2 block xác nhận; chain giả lập tự đào nên 1 là đủ
export const CONFIRMATIONS = useLocal ? 1 : 2;

export const COVER_ADDRESS = (process.env.NEXT_PUBLIC_COVER_ADDRESS || "") as Address;

// Token test pUSDC của riêng QMS Pulse (6 số lẻ, có faucet), KHÔNG phải USDC của QWAP. Chạy local thì dùng TestUSDC giả lập.
export const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ||
  "0xb9D20116d1f388c7Df7f916f9f06F1ad5D929b9a") as Address;

export const USDC_DECIMALS = 6;

export const FAUCET_URL = "https://faucet.testnet.qms.finance";

export const WALLETCONNECT_PROJECT_ID = process.env.NEXT_PUBLIC_WC_PROJECT_ID || "qms-pulse";

// Chỉ dùng khi kiểm giao diện bằng trình duyệt tự động: cho vào /app mà không cần ví
export const SKIP_WALLET_GUARD = process.env.NEXT_PUBLIC_DEV_SKIP_GUARD === "1";
export const PAYOUT_MULTIPLE = 2n; // contract trả gấp đôi số tiền đã mua (khớp SlowBlockCover.PAYOUT_MULTIPLE)
