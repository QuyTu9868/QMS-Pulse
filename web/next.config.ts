import type { NextConfig } from "next";

// RainbowKit -> @wagmi/connectors -> @base-org/account -> Coinbase CDP SDK -> các gói @x402 không được cài kèm,
// làm build lỗi. App không dùng ví Base Account nên trỏ gói đó về một file giả.
const nextConfig: NextConfig = {
  turbopack: { resolveAlias: { "@base-org/account": "./lib/base-account-stub.js" } },
};

export default nextConfig;
