// Kiểm header dựng lại khớp mã hash trên chain đang trỏ tới bởi NEXT_PUBLIC_RPC_URL (dùng cho chain giả lập)
import { keccak256 } from "viem";
import { fetchBlock, rawHeader } from "../lib/header";
import { latestBlock } from "../lib/pulse";
const [tip] = await latestBlock();
let bad = 0;
for (const n of [1, 2, 200, 201, 450, 451, tip - 1, tip]) {
  const b = await fetchBlock(n);
  const ok = keccak256(rawHeader(b)) === b.hash;
  if (!ok) bad++;
  console.log(ok ? "OK  " : "FAIL", "block", n, "fields:", Object.keys(b).filter((k) => b[k] !== undefined).length);
}
process.exit(bad ? 1 : 0);
