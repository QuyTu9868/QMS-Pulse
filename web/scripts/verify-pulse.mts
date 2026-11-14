// Kiểm chứng phần dữ liệu của bảng theo dõi. Chạy: npx tsx scripts/verify-pulse.mts <đường dẫn ts.json>
// 1) Số liệu tính ra phải khớp kết quả nghiên cứu ban đầu (20.000 block)
// 2) Header dựng lại từ RPC phải khớp mã hash thật
// 3) Đo thời gian tải 8000 block gần nhất
import { readFileSync } from "node:fs";
import { keccak256 } from "viem";
import { countOver, fetchBlockTimes, gapsOf, histogram, hourlySeries, latestBlock, summary, windowProbability, claimableEvents, type BlockTime } from "../lib/pulse";
import { fetchBlock, rawHeader } from "../lib/header";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name} ${detail}`);
};
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

// ---- 1. Số liệu so với nghiên cứu
const times = JSON.parse(readFileSync(process.argv[2], "utf8")) as BlockTime[];
const gaps = gapsOf(times);
const s = summary(gaps);
console.log(`\n[1] ${times.length} block, ${gaps.length} khoảng cách`, s);
check("trung bình ~11.58s", near(s.meanSec, 11.58, 0.05));
check("trung vị 11s", s.medianSec === 11);
check("p90 21s (cho phép lệch 1s do cách làm tròn)", near(s.p90Sec, 21, 1));
check("p99 35s (cho phép lệch 1s)", near(s.p99Sec, 35, 1));
check("lớn nhất 76s", s.maxSec === 76);
const over = countOver(gaps, [30, 40, 45, 60, 90]);
check("số lần > 30s = 344", over[30] === 344, `(được ${over[30]})`);
check("số lần > 40s = 99", over[40] === 99, `(được ${over[40]})`);
check("số lần > 45s = 58", over[45] === 58, `(được ${over[45]})`);
check("số lần > 60s = 7", over[60] === 7, `(được ${over[60]})`);
check("số lần > 90s = 0", over[90] === 0, `(được ${over[90]})`);

// Xác suất theo cửa sổ. Nghiên cứu không tính thời gian chờ nên so với waitSec = 0.
const P = (x: number, w: number, wait = 0) => windowProbability(gaps, times, x, w, { waitSec: wait });
console.log("xác suất (không chờ):", { "60s/1h": P(60, 3600), "60s/6h": P(60, 21600), "45s/1h": P(45, 3600), "40s/1h": P(40, 3600) });
check("60s/1h ~9.4% (lệch <= 2 điểm)", near(P(60, 3600) * 100, 9.4, 2));
check("60s/6h ~41% (lệch <= 4 điểm)", near(P(60, 21600) * 100, 41, 4));
check("45s/1h ~57% (lệch <= 4 điểm)", near(P(45, 3600) * 100, 57, 4));
check("40s/1h ~76% (lệch <= 4 điểm)", near(P(40, 3600) * 100, 76, 4));
console.log("xác suất (chờ 36s, đúng như sản phẩm):", { "60s/1h": P(60, 3600, 36), "40s/1h": P(40, 3600, 36) });

const hs = hourlySeries(gaps, 60);
check("biểu đồ theo giờ có dữ liệu", hs.length >= 60, `(${hs.length} giờ)`);
const hist = histogram(gaps);
check("histogram cộng đủ số khoảng cách", hist.reduce((a, b) => a + b.count, 0) === gaps.length);
const ev = claimableEvents(gaps, { startBlock: 0, end: Number.MAX_SAFE_INTEGER }, 60);
check("tìm được 7 lần kẹt > 60s", ev.length === 7, `(được ${ev.length})`);
const only = claimableEvents(gaps, { startBlock: ev[0].block + 1, end: Number.MAX_SAFE_INTEGER }, 60);
check("gói bắt đầu sau lần kẹt thì không đòi được lần đó", !only.some((g) => g.block === ev[0].block));

// ---- 2. Header dựng lại
console.log("\n[2] Dựng lại header");
const fixtures = JSON.parse(readFileSync("../contracts/test/fixtures/headers.json", "utf8")) as Record<string, { raw: string; hash: string }>;
for (const [n, f] of Object.entries(fixtures)) {
  const b = await fetchBlock(Number(n));
  const raw = rawHeader(b);
  check(`block ${n}: header khớp file mẫu và mã hash`, raw === f.raw && keccak256(raw) === b.hash);
}
const tip = await latestBlock();
for (let n = tip[0] - 4; n <= tip[0]; n++) {
  const b = await fetchBlock(n);
  check(`block ${n} (mới): mã hash khớp`, keccak256(rawHeader(b)) === b.hash);
}

// ---- 3. Tốc độ tải
console.log("\n[3] Tải 8000 block gần nhất");
const t0 = Date.now();
const fresh = await fetchBlockTimes(tip[0] - 7999, tip[0]);
const secs = (Date.now() - t0) / 1000;
check("tải đủ 8000 block", fresh.length === 8000, `(${fresh.length})`);
check("mất dưới 30 giây", secs < 30, `(${secs.toFixed(1)}s)`);
const fg = gapsOf(fresh);
console.log("26 giờ gần nhất:", summary(fg), "| số lần > 60s:", countOver(fg, [60])[60]);

console.log(failed ? `\n${failed} mục LỖI` : "\nTất cả đều đạt");
process.exit(failed ? 1 : 0);
