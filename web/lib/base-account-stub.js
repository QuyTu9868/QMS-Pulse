// Thay cho @base-org/account. Gói thật kéo theo Coinbase CDP SDK và các gói @x402 không cài được.
// App không dùng ví Base Account, nên chọn ví này sẽ báo lỗi rõ ràng.
export function createBaseAccountSDK() {
  throw new Error("Base Account is not supported in this app. Use MetaMask or another browser wallet.");
}
