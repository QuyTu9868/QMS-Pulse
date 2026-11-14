// Dữ liệu cho bảng theo dõi: đọc giờ của các block qua RPC rồi tính khoảng cách giữa các block.
// Không import gì từ React hay viem nên chạy được cả trong trình duyệt lẫn script kiểm thử.

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://rpc.testnet.qms.finance"; // mặc định là RPC của QMS (CORS mở, gọi thẳng từ trình duyệt)

export type BlockTime = [number, number]; // [số block, giờ block tính bằng giây unix]

export type Gap = {
  block: number; // block N, là block đầu của cặp (N, N+1)
  startTs: number; // giờ của block N
  gap: number; // giờ của block N+1 trừ giờ của block N, tính bằng giây
};

// ------------------------------------------------------------------ đọc RPC

type Call = { method: string; params: unknown[] };

async function rpcBatch(calls: Call[], signal?: AbortSignal): Promise<unknown[]> {
  const body = calls.map((c, i) => ({ jsonrpc: "2.0", id: i, method: c.method, params: c.params }));
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(RPC_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
      const out = (await res.json()) as { id: number; result?: unknown; error?: { message: string } }[];
      const list = Array.isArray(out) ? out : [out];
      list.sort((a, b) => a.id - b.id);
      return list.map((x) => {
        if (x.error) throw new Error(x.error.message);
        return x.result;
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1))); // chờ rồi thử lại
    }
  }
  throw lastError;
}

export async function latestBlock(signal?: AbortSignal): Promise<BlockTime> {
  const [b] = (await rpcBatch([{ method: "eth_getBlockByNumber", params: ["latest", false] }], signal)) as [
    { number: string; timestamp: string },
  ];
  return [Number(b.number), Number(b.timestamp)];
}

/** Lấy giờ của các block từ `from` đến `to` (gồm cả hai đầu), chia lô 100 block, chạy song song vài lô. */
export async function fetchBlockTimes(
  from: number,
  to: number,
  opts: { concurrency?: number; signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<BlockTime[]> {
  const { concurrency = 6, signal, onProgress } = opts;
  const chunks: [number, number][] = [];
  for (let s = from; s <= to; s += 100) chunks.push([s, Math.min(s + 99, to)]);

  const out: BlockTime[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < chunks.length) {
      const [a, b] = chunks[next++];
      const calls: Call[] = [];
      for (let n = a; n <= b; n++) calls.push({ method: "eth_getBlockByNumber", params: ["0x" + n.toString(16), false] });
      const res = (await rpcBatch(calls, signal)) as ({ number: string; timestamp: string } | null)[];
      for (const r of res) if (r) out.push([Number(r.number), Number(r.timestamp)]);
      done += b - a + 1;
      onProgress?.(done, to - from + 1);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, worker));
  return out.sort((x, y) => x[0] - y[0]);
}

// ------------------------------------------------------------------ lưu tạm trong trình duyệt

const CACHE_KEY = "qms-pulse:v1";

/**
 * Lấy giờ của `count` block gần nhất. Lần đầu tải đủ, các lần sau chỉ tải phần mới (lưu trong localStorage).
 * Chain reset thì số block quay về từ đầu, khi đó bỏ bộ nhớ cũ và tải lại.
 */
export async function loadRecentBlockTimes(
  count: number,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<BlockTime[]> {
  const [tipNumber] = await latestBlock(signal);
  const from = Math.max(0, tipNumber - count + 1);

  let cached: BlockTime[] = [];
  if (typeof window !== "undefined") {
    try {
      cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]") as BlockTime[];
    } catch {
      cached = [];
    }
  }

  // Kiểm bộ nhớ cũ còn đúng chain này không: block cuối phải còn tồn tại và trùng giờ
  if (cached.length) {
    const [lastN, lastTs] = cached[cached.length - 1];
    let valid = lastN <= tipNumber;
    if (valid) {
      const [b] = (await rpcBatch([{ method: "eth_getBlockByNumber", params: ["0x" + lastN.toString(16), false] }], signal)) as [
        { timestamp: string } | null,
      ];
      valid = !!b && Number(b.timestamp) === lastTs;
    }
    if (!valid) cached = [];
  }

  cached = cached.filter(([n]) => n >= from);
  const haveTo = cached.length ? cached[cached.length - 1][0] : from - 1;
  const fresh = haveTo < tipNumber ? await fetchBlockTimes(haveTo + 1, tipNumber, { signal, onProgress }) : [];
  const all = [...cached, ...fresh];

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(all));
    } catch {
      // bộ nhớ đầy thì bỏ qua, lần sau tải lại
    }
  }
  return all;
}

// ------------------------------------------------------------------ tính toán

/** Khoảng cách giữa các cặp block liền nhau (bỏ qua chỗ thiếu block) */
export function gapsOf(times: BlockTime[]): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 1; i < times.length; i++) {
    if (times[i][0] !== times[i - 1][0] + 1) continue;
    gaps.push({ block: times[i - 1][0], startTs: times[i - 1][1], gap: times[i][1] - times[i - 1][1] });
  }
  return gaps;
}

export type Summary = { count: number; meanSec: number; medianSec: number; p90Sec: number; p99Sec: number; maxSec: number };

export function summary(gaps: Gap[]): Summary {
  const g = gaps.map((x) => x.gap).sort((a, b) => a - b);
  const n = g.length;
  if (!n) return { count: 0, meanSec: 0, medianSec: 0, p90Sec: 0, p99Sec: 0, maxSec: 0 };
  const at = (p: number) => g[Math.min(n - 1, Math.floor(p * n))];
  return { count: n, meanSec: g.reduce((a, b) => a + b, 0) / n, medianSec: at(0.5), p90Sec: at(0.9), p99Sec: at(0.99), maxSec: g[n - 1] };
}

/** Số lần khoảng cách vượt từng ngưỡng (hơn hẳn, không tính bằng) */
export function countOver(gaps: Gap[], thresholds: number[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const t of thresholds) out[t] = gaps.filter((g) => g.gap > t).length;
  return out;
}

/** Các lần kẹt (khoảng cách > ngưỡng), mới nhất lên đầu */
export function slowEvents(gaps: Gap[], thresholdSec: number): Gap[] {
  return gaps.filter((g) => g.gap > thresholdSec).sort((a, b) => b.block - a.block);
}

/**
 * Xác suất để một gói dài `windowSec` giây gặp ít nhất một lần kẹt > `thresholdSec`.
 * Thử mọi giờ mua trong quá khứ (mỗi `stepSec` giây một lần). Gói bắt đầu sau `waitSec` giây
 * (xấp xỉ thời gian chờ 3 block) và lần kẹt phải BẮT ĐẦU trong khoảng [mua + wait, mua + windowSec),
 * đúng như điều kiện trả tiền của contract.
 */
export function windowProbability(
  gaps: Gap[],
  times: BlockTime[],
  thresholdSec: number,
  windowSec: number,
  opts: { waitSec?: number; stepSec?: number } = {},
): number {
  const { waitSec = 36, stepSec = 60 } = opts;
  if (times.length < 2) return 0;
  const starts = gaps.filter((g) => g.gap > thresholdSec).map((g) => g.startTs).sort((a, b) => a - b);
  const t0 = times[0][1];
  const t1 = times[times.length - 1][1];
  let total = 0;
  let hit = 0;
  for (let s = t0; s + windowSec <= t1; s += stepSec) {
    total++;
    // tìm lần kẹt đầu tiên bắt đầu từ s + waitSec trở đi
    let lo = 0;
    let hi = starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid] < s + waitSec) lo = mid + 1;
      else hi = mid;
    }
    if (lo < starts.length && starts[lo] < s + windowSec) hit++;
  }
  return total ? hit / total : 0;
}

export type HourPoint = { hourStart: number; maxGap: number; slowCount: number; blocks: number };

/** Gom theo giờ: khoảng cách lớn nhất và số lần kẹt trong từng giờ (dùng cho biểu đồ) */
export function hourlySeries(gaps: Gap[], thresholdSec: number): HourPoint[] {
  const map = new Map<number, HourPoint>();
  for (const g of gaps) {
    const h = Math.floor(g.startTs / 3600) * 3600;
    const p = map.get(h) ?? { hourStart: h, maxGap: 0, slowCount: 0, blocks: 0 };
    p.maxGap = Math.max(p.maxGap, g.gap);
    p.blocks++;
    if (g.gap > thresholdSec) p.slowCount++;
    map.set(h, p);
  }
  return [...map.values()].sort((a, b) => a.hourStart - b.hourStart);
}

/** Phân bố khoảng cách theo ô rộng `binSec` giây, ô cuối gom mọi giá trị từ `maxSec` trở lên */
export function histogram(gaps: Gap[], binSec = 5, maxSec = 70): { from: number; count: number }[] {
  const bins = Array.from({ length: Math.floor(maxSec / binSec) + 1 }, (_, i) => ({ from: i * binSec, count: 0 }));
  for (const g of gaps) bins[Math.min(bins.length - 1, Math.floor(g.gap / binSec))].count++;
  return bins;
}

/** Các lần kẹt mà một gói có thể đòi tiền: cùng điều kiện với contract */
export function claimableEvents(
  gaps: Gap[],
  policy: { startBlock: number; end: number },
  thresholdSec: number,
): Gap[] {
  return gaps.filter((g) => g.gap > thresholdSec && g.block >= policy.startBlock && g.startTs < policy.end).sort((a, b) => b.block - a.block);
}
