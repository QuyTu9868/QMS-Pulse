// Danh sách bước có trạng thái: chưa tới, đang làm, chờ ví, chờ block, xong, lỗi.
import type { TxState } from "@/lib/hooks";
import { CONFIRMATIONS } from "@/lib/config";

export type StepStatus = "todo" | "current" | "signing" | "pending" | "done" | "error";

export type Step = { label: string; status: StepStatus; note?: string };

// Đổi trạng thái giao dịch sang trạng thái bước
export function stepFromTx(tx: TxState, isDone: boolean, isCurrent: boolean): { status: StepStatus; note?: string } {
  if (isDone) return { status: "done" };
  if (tx.status === "signing") return { status: "signing", note: "Waiting for your signature in the wallet" };
  if (tx.status === "pending") return { status: "pending", note: `Sent. Waiting for ${CONFIRMATIONS} block confirmation${CONFIRMATIONS > 1 ? "s" : ""}` };
  if (tx.status === "error") return { status: "error", note: tx.error };
  return { status: isCurrent ? "current" : "todo" };
}

export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={i} className={`step ${s.status}`} aria-current={s.status === "current" || s.status === "signing" || s.status === "pending" ? "step" : undefined}>
          <span className="n" aria-hidden>
            {s.status === "done" ? (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
            ) : s.status === "signing" || s.status === "pending" ? <span className="spinner small" /> : i + 1}
          </span>
          <div>
            <div className="step-label">{s.label}</div>
            {s.note && <div className="step-note">{s.note}</div>}
          </div>
          <span className="sr-only">{s.status}</span>
        </li>
      ))}
    </ol>
  );
}
