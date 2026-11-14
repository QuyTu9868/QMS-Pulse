"use client";
// Hai đồ thị trên cùng một trục thời gian:
//  1) Đồ thị giờ tàu: trục dọc là số block, trục ngang là thời gian. Chain đều thì gần như đường chéo thẳng
//     (nét đứt là chain đều tuyệt đối), chỗ kẹt là đoạn nằm ngang màu đỏ.
//  2) Dải khoảng cách: mỗi block một vạch, cao bằng số giây kể từ block trước; vạch vượt ngưỡng màu đỏ.
import { useEffect, useMemo, useRef, useState } from "react";
import type { BlockTime } from "@/lib/pulse";
import { clock, mmss } from "@/lib/format";

const L = 56; // lề trái cho nhãn
const R = 16;
const T = 22;
const H1 = 190; // chiều cao đồ thị giờ tàu
const GAP = 36;
const H2 = 96; // chiều cao dải khoảng cách
const AX = 30; // chỗ cho nhãn thời gian
const TOTAL = T + H1 + GAP + H2 + AX;
const RED = "#c8161d";
const INK = "#16140f";

type Props = { times: BlockTime[]; windowSec: number; threshold: number };

export function TimetableChart({ times, windowSec, threshold }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(900);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(300, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(300, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => {
    if (times.length < 2) return null;
    const t1 = times[times.length - 1][1];
    const want = t1 - windowSec;
    let lo = 0;
    let hi = times.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (times[m][1] < want) lo = m + 1;
      else hi = m;
    }
    const pts = times.slice(lo);
    if (pts.length < 2) return null;
    const stalls: { i: number; gap: number }[] = [];
    let maxGap = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i + 1][0] !== pts[i][0] + 1) continue;
      const g = pts[i + 1][1] - pts[i][1];
      maxGap = Math.max(maxGap, g);
      if (g > threshold) stalls.push({ i, gap: g });
    }
    return { pts, t0: pts[0][1], t1, n0: pts[0][0], n1: pts[pts.length - 1][0], stalls, maxGap };
  }, [times, windowSec, threshold]);

  if (!view) return <div className="empty">Not enough blocks yet.</div>;

  const { pts, t0, t1, n0, n1, stalls, maxGap } = view;
  const plotW = Math.max(10, Math.floor(W - L - R));
  const span = t1 - t0 || 1;
  const x = (ts: number) => L + ((ts - t0) / span) * plotW;
  const yM = (n: number) => T + H1 - ((n - n0) / (n1 - n0 || 1)) * H1;
  // Trục dọc của dải khoảng cách tối đa 150 giây để một lần ngừng rất dài không làm dẹp các vạch còn lại; vạch vượt mức bị cắt ở đỉnh
  const yMax = Math.min(150, Math.max(80, Math.ceil(maxGap / 10) * 10 + 10));
  const gBase = T + H1 + GAP + H2;
  const yG = (g: number) => gBase - (g / yMax) * H2;

  // Đường giờ tàu: lấy mẫu thưa cho nhẹ, nhưng luôn giữ hai đầu của mỗi chỗ kẹt
  const step = Math.max(1, Math.floor(pts.length / (plotW * 1.5)));
  const keep = new Uint8Array(pts.length);
  for (let i = 0; i < pts.length; i += step) keep[i] = 1;
  keep[pts.length - 1] = 1;
  for (const s of stalls) keep[s.i] = keep[s.i + 1] = 1;
  let line = "";
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) line += `${line ? "L" : "M"}${x(pts[i][1]).toFixed(1)} ${yM(pts[i][0]).toFixed(1)}`;
  }

  // Dải khoảng cách: mỗi cột pixel lấy khoảng cách lớn nhất
  const col = new Float32Array(plotW);
  for (let i = 0; i < pts.length - 1; i++) {
    if (pts[i + 1][0] !== pts[i][0] + 1) continue;
    const c = Math.min(plotW - 1, Math.max(0, Math.floor(((pts[i][1] - t0) / span) * plotW)));
    col[c] = Math.max(col[c], Math.min(yMax, pts[i + 1][1] - pts[i][1]));
  }
  let calm = "";
  let hot = "";
  for (let c = 0; c < plotW; c++) {
    if (!col[c]) continue;
    const seg = `M${L + c + 0.5} ${gBase}V${yG(col[c]).toFixed(1)}`;
    if (col[c] > threshold) hot += seg;
    else calm += seg;
  }

  const biggest = [...stalls].sort((a, b) => b.gap - a.gap).slice(0, 4);
  const tickCount = plotW < 520 ? 4 : 7; // màn hẹp thì bớt mốc giờ cho khỏi dính nhau
  const ticks = Array.from({ length: tickCount }, (_, k) => t0 + (k * span) / (tickCount - 1));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const ts = t0 + ((px - L) / plotW) * span;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (pts[m][1] < ts) lo = m + 1;
      else hi = m;
    }
    setHover(px < L || px > W - R ? null : lo);
  }

  const h = hover !== null ? pts[hover] : null;
  const hg = hover !== null && hover < pts.length - 1 ? pts[hover + 1][1] - pts[hover][1] : null;

  return (
    <div className="chart" ref={wrap}>
      <div className="chart-readout" aria-live="off">
        {h ? (
          <>
            {clock(h[1])} · block #{h[0].toLocaleString("en-US")}
            {hg !== null && <> · next block after <strong style={{ color: hg > threshold ? RED : INK }}>{hg} s</strong></>}
          </>
        ) : (
          <span className="muted">Point at the chart to read a block.</span>
        )}
      </div>
      <svg
        width={W}
        height={TOTAL}
        viewBox={`0 0 ${W} ${TOTAL}`}
        role="img"
        aria-label={`Block timing over the last ${Math.round(span / 3600)} hours. ${stalls.length} stalls above ${threshold} seconds.`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        style={{ touchAction: "pan-y" }}
      >
        {/* khung hai đồ thị */}
        <rect x={L} y={T} width={plotW} height={H1} fill="none" stroke={INK} strokeWidth="1" />
        <rect x={L} y={T + H1 + GAP} width={plotW} height={H2} fill="none" stroke={INK} strokeWidth="1" />
        <text x={L - 8} y={T + 12} textAnchor="end">#{n1.toLocaleString("en-US")}</text>
        <text x={L - 8} y={T + H1} textAnchor="end">#{n0.toLocaleString("en-US")}</text>
        <text x={L} y={T - 7}>Block number</text>
        <text x={L} y={T + H1 + GAP - 7}>Seconds since the previous block</text>

        {/* chain đều tuyệt đối */}
        <line x1={x(t0)} y1={yM(n0)} x2={x(t1)} y2={yM(n1)} stroke={INK} strokeWidth="1" strokeDasharray="4 4" opacity="0.55" />
        <path d={line} fill="none" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        {stalls.map((s) => (
          <line key={s.i} x1={x(pts[s.i][1])} y1={yM(pts[s.i][0])} x2={x(pts[s.i + 1][1])} y2={yM(pts[s.i + 1][0])} stroke={RED} strokeWidth="4" strokeLinecap="round" />
        ))}
        {biggest.map((s) => {
          const cx = Math.min(W - R - 18, Math.max(L + 18, x(pts[s.i][1])));
          return (
            <g key={`l${s.i}`}>
              <circle cx={x(pts[s.i][1])} cy={yM(pts[s.i][0])} r="4.5" fill={RED} />
              <text className="lbl-stall" x={cx} y={yM(pts[s.i][0]) - 11} textAnchor="middle">{mmss(s.gap)}</text>
            </g>
          );
        })}

        {/* dải khoảng cách */}
        {yMax >= 60 && [30, 60].filter((g) => g < yMax).map((g) => (
          <g key={g}>
            <line x1={L} x2={L + plotW} y1={yG(g)} y2={yG(g)} stroke="#c4bb9a" strokeWidth="1" />
            <text x={L - 8} y={yG(g) + 4} textAnchor="end">{g} s</text>
          </g>
        ))}
        <path d={calm} stroke={INK} strokeWidth="1" opacity="0.6" />
        <path d={hot} stroke={RED} strokeWidth="2" />
        {threshold < yMax && (
          <g>
            <line x1={L} x2={L + plotW} y1={yG(threshold)} y2={yG(threshold)} stroke={RED} strokeWidth="1.5" strokeDasharray="5 4" />
            <text className="lbl-stall" x={L + plotW - 4} y={yG(threshold) - 5} textAnchor="end">stall above {threshold} s</text>
          </g>
        )}
        <text x={L - 8} y={gBase + 4} textAnchor="end">0</text>

        {/* trục thời gian */}
        {ticks.map((ts, k) => (
          <text key={k} x={x(ts)} y={TOTAL - 8} textAnchor={k === 0 ? "start" : k === ticks.length - 1 ? "end" : "middle"}>{clock(ts, false)}</text>
        ))}

        {/* con trỏ */}
        {h && <line x1={x(h[1])} x2={x(h[1])} y1={T} y2={gBase} stroke={INK} strokeWidth="1" opacity="0.5" />}
      </svg>
    </div>
  );
}
