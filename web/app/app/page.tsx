"use client";
// Màn hình chính: bảng theo dõi chain (trái), quầy bán gói và vé của tôi (phải)
import { useMemo, useState } from "react";
import { BlockClock } from "@/components/BlockClock";
import { CoverDesk } from "@/components/CoverDesk";
import { StallList } from "@/components/StallList";
import { Tickets } from "@/components/Tickets";
import { TimetableChart } from "@/components/TimetableChart";
import { dur, mmss, pct } from "@/lib/format";
import { useNow, usePulse } from "@/lib/hooks";
import { countOver, summary, windowProbability } from "@/lib/pulse";

const WINDOWS = [
  { sec: 3600, label: "1 h" },
  { sec: 21600, label: "6 h" },
  { sec: 93600, label: "26 h" },
];

export default function Timetable() {
  const now = useNow();
  const pulse = usePulse(8000);
  const [win, setWin] = useState(3600);
  const [thr, setThr] = useState(60);
  const [fresh, setFresh] = useState(false);

  const { times, gaps, tip } = pulse;
  const inWindow = useMemo(() => (tip ? gaps.filter((g) => g.startTs >= tip[1] - win) : []), [gaps, tip, win]);
  const sum = useMemo(() => summary(inWindow), [inWindow]);
  const stalls = useMemo(() => countOver(inWindow, [thr])[thr] ?? 0, [inWindow, thr]);
  // Xác suất tính trên toàn bộ dữ liệu đã tải (tối đa khoảng 26 giờ), cho gói 1 giờ
  const chance = useMemo(() => (times.length > 1 ? windowProbability(gaps, times, thr, 3600) : null), [gaps, times, thr]);
  const spanH = times.length > 1 ? (times[times.length - 1][1] - times[0][1]) / 3600 : 0;
  const loadedPct = pulse.progress ? Math.round((pulse.progress.done / pulse.progress.total) * 100) : 100;

  return (
    <main className="page">
      <div className="desk">
        <div className="stack">
          <BlockClock tip={tip} now={now} />

          <section className="board" aria-labelledby="chart-title">
            <div className="board-head">
              <h2 id="chart-title">Timetable</h2>
              <div className="actions">
                <div className="seg" role="group" aria-label="Time window">
                  {WINDOWS.map((w) => (
                    <button key={w.sec} aria-pressed={win === w.sec} onClick={() => setWin(w.sec)}>{w.label}</button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Stall threshold">
                  {[40, 60].map((t) => (
                    <button key={t} aria-pressed={thr === t} onClick={() => setThr(t)}>{t} s</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="board-body">
              {pulse.error ? (
                <p className="notice err">Could not read the chain: {pulse.error}</p>
              ) : pulse.progress ? (
                <p className="empty" role="status">Reading the last blocks from the chain… {loadedPct}%</p>
              ) : (
                <>
                  <p className="small muted" style={{ marginBottom: "var(--s3)" }}>
                    A healthy chain climbs in a straight line. The dashed line is a perfectly regular chain; a red flat run is a stall.
                  </p>
                  <TimetableChart times={times} windowSec={win} threshold={thr} />
                </>
              )}
            </div>
            {!pulse.progress && !pulse.error && (
              <dl className="keys" style={{ margin: 0 }}>
                <div><dt>Blocks in the last {dur(win)}</dt><dd className="num">{(sum.count + 1).toLocaleString("en-US")}</dd></div>
                <div><dt>Average gap</dt><dd className="num">{sum.meanSec.toFixed(1)} s</dd></div>
                <div><dt>Slowest 1 in 100</dt><dd className="num">{sum.p99Sec} s</dd></div>
                <div><dt>Longest gap</dt><dd className="num">{mmss(sum.maxSec)}</dd></div>
                <div><dt>Stalls above {thr} s</dt><dd className="num">{stalls}</dd></div>
                <div>
                  <dt>Chance of one in the next hour</dt>
                  <dd className="num">{chance === null ? "..." : pct(chance)}</dd>
                </div>
              </dl>
            )}
            {!pulse.progress && !pulse.error && spanH > 0 && (
              <p className="small muted" style={{ padding: "var(--s2) var(--s4) var(--s3)" }}>
                The chance is how often a 1 hour cover would have paid over the last {spanH.toFixed(0)} hours of data. It is history, not a forecast.
              </p>
            )}
          </section>

          <section className="board" aria-labelledby="stalls-title">
            <div className="board-head">
              <h2 id="stalls-title">Stalls above {thr} s</h2>
              <span className="small muted">in the last {dur(win)}</span>
            </div>
            {tip && <StallList gaps={gaps} threshold={thr} windowSec={win} tipTs={tip[1]} />}
          </section>
        </div>

        <div className="stack">
          <CoverDesk onBought={() => setFresh(true)} />
          <Tickets gaps={gaps} tip={tip} now={now} freshFirst={fresh} ready={!pulse.progress && !pulse.error} />
        </div>
      </div>
    </main>
  );
}
