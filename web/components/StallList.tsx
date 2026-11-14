// Danh sách các lần kẹt kiểu bảng giờ: block, giờ, khoảng cách
import type { Gap } from "@/lib/pulse";
import { clock, mmss } from "@/lib/format";

export function StallList({ gaps, threshold, windowSec, tipTs }: { gaps: Gap[]; threshold: number; windowSec: number; tipTs: number }) {
  const rows = gaps.filter((g) => g.gap > threshold && g.startTs >= tipTs - windowSec).sort((a, b) => b.block - a.block);
  const shown = rows.slice(0, 8);
  return (
    <div>
      {rows.length === 0 ? (
        <p className="empty">No gap above {threshold} s in this window. The chain ran on time.</p>
      ) : (
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th>Blocks</th>
                <th>Departed</th>
                <th className="r">Gap (m:ss)</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => (
                <tr key={g.block}>
                  <td className="num">#{g.block.toLocaleString("en-US")} to #{(g.block + 1).toLocaleString("en-US")}</td>
                  <td className="num">{clock(g.startTs)}</td>
                  <td className="r late-by">{mmss(g.gap)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > shown.length && <p className="small muted" style={{ padding: "var(--s3) var(--s3) 0" }}>{rows.length - shown.length} older stalls in this window are not listed.</p>}
    </div>
  );
}
