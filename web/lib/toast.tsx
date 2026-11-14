"use client";
// Thông báo góc màn hình cho mọi giao dịch: đang chờ ví, đang chờ block, xong, lỗi.
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { appChain } from "./config";

export type ToastKind = "wait" | "done" | "error";
export type Toast = { id: number; kind: ToastKind; title: string; body?: string; hash?: string };

type Ctx = { show: (t: Omit<Toast, "id">, id?: number) => number; close: (id: number) => void };
const ToastCtx = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const close = useCallback((id: number) => {
    setItems((x) => x.filter((t) => t.id !== id));
    clearTimeout(timers.current.get(id));
  }, []);

  // Gọi lại với cùng id để cập nhật thông báo đang có (vd: chờ ví -> chờ block -> xong)
  const show = useCallback((t: Omit<Toast, "id">, id?: number) => {
    const tid = id ?? nextId.current++;
    setItems((x) => (x.some((i) => i.id === tid) ? x.map((i) => (i.id === tid ? { ...t, id: tid } : i)) : [...x, { ...t, id: tid }]));
    clearTimeout(timers.current.get(tid));
    if (t.kind === "done") timers.current.set(tid, setTimeout(() => close(tid), 7000)); // thành công tự tắt
    return tid;
  }, [close]);

  const explorer = appChain.blockExplorers?.default.url;
  return (
    <ToastCtx.Provider value={{ show, close }}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} role={t.kind === "error" ? "alert" : "status"}>
            <span className="toast-icon" aria-hidden>
              {t.kind === "wait" ? <span className="spinner" /> : t.kind === "done" ? (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 4v5M8 11.5v.5" /></svg>
              )}
            </span>
            <div className="toast-text">
              <div className="toast-title">{t.title}</div>
              {t.body && <div className="toast-body">{t.body}</div>}
              {t.hash && explorer && (
                <a className="toast-body" href={`${explorer}/tx/${t.hash}`} target="_blank" rel="noreferrer">View transaction</a>
              )}
            </div>
            <button className="toast-close" onClick={() => close(t.id)} aria-label="Dismiss">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 4l8 8M12 4l-8 8" /></svg>
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error("useToast must be used inside ToastProvider");
  return c;
}
