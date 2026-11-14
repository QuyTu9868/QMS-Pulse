// Số lớn kiểu bảng chuyến: block mới nhất ra cách đây bao lâu, và trạng thái
import type { BlockTime } from "@/lib/pulse";
import { clock, mmss } from "@/lib/format";

export function statusOf(age: number | null) {
  if (age === null) return { key: "idle", label: "Reading" };
  if (age <= 25) return { key: "ontime", label: "On time" };
  if (age <= 60) return { key: "late", label: "Late" };
  return { key: "stalled", label: "Stalled" };
}

export function BlockClock({ tip, now }: { tip: BlockTime | null; now: number }) {
  const age = tip ? Math.max(0, now - tip[1]) : null;
  const st = statusOf(age);
  return (
    <section className="board" aria-label="Latest block">
      <div className="clock">
        <div className="clock-age" aria-live="off">
          {age === null ? "--" : age < 100 ? age : mmss(age)}
          <small>{age !== null && age >= 100 ? "min" : "s"}</small>
        </div>
        <div className="clock-meta">
          <div className="big">since the last block</div>
          <div className="muted">{tip ? `Block #${tip[0].toLocaleString("en-US")} at ${clock(tip[1])}` : "Reading the chain"}</div>
          <div className="small muted">Normal is about 12 s. Above 60 s counts as a stall.</div>
        </div>
        <div className={`status-word ${st.key}`} role="status">{st.label}</div>
      </div>
    </section>
  );
}
