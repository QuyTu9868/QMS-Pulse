// Hàm định dạng số và giờ để hiển thị
import { formatUnits } from "viem";
import { USDC_DECIMALS } from "./config";

/** 1300000n -> "1.3" (bỏ số 0 thừa) */
export function usdc(v: bigint): string {
  const s = formatUnits(v, USDC_DECIMALS);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

/** 69 -> "1:09" (phút:giây) */
export function mmss(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 3600 -> "1 h", 600 -> "10 min" */
export function dur(sec: number): string {
  if (sec % 3600 === 0) return `${sec / 3600} h`;
  if (sec % 60 === 0) return `${sec / 60} min`;
  return `${sec} s`;
}

/** Giờ địa phương dạng 14:02:11 */
export function clock(ts: number, withSeconds = true): string {
  return new Date(ts * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: withSeconds ? "2-digit" : undefined,
    hour12: false,
  });
}

/** Thời gian còn lại, ví dụ "42 min", "1 h 05 min", "ended" */
export function remaining(endTs: number, now: number): string {
  const s = endTs - now;
  if (s <= 0) return "ended";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return `${m} min ${String(s % 60).padStart(2, "0")} s`;
  return `${s} s`;
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;
export const ticket = (id: number) => `T-${String(id + 1).padStart(4, "0")}`;
