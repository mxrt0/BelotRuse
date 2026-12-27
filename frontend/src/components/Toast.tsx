import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "../services/i18n";

export type ToastTone = "ok" | "error";
interface ToastMessage { id: number; tone: ToastTone; text: string }

// Success notes go quickly; errors stay a little longer so they can be read.
const durations: Record<ToastTone, number> = { ok: 3000, error: 4500 };

/** A single short-lived notice at the bottom of the screen. Returns the element to render and a function to show a message. */
export function useToast(): [React.ReactNode, (tone: ToastTone, text: string) => void] {
    const [toast, setToast] = useState<ToastMessage | null>(null);
    const counter = useRef(0);

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => setToast(null), durations[toast.tone]);
        return () => window.clearTimeout(timer);
    }, [toast]);

    const show = useCallback((tone: ToastTone, text: string) => setToast({ id: ++counter.current, tone, text }), []);

    const element = (
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[80] flex justify-center px-4">
            {toast && <div key={toast.id} role={toast.tone === "error" ? "alert" : "status"}
                className="toast-in pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl border border-white/10 bg-felt-900/95 py-3 pl-3.5 pr-2 text-sm text-ink shadow-[0_12px_40px_#00000080] backdrop-blur-md">
                <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full ${toast.tone === "ok" ? "bg-emerald-400/15 text-emerald-300" : "bg-red-400/15 text-red-300"}`}>
                    {toast.tone === "ok"
                        ? <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
                        : <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M10 5v6M10 14.5v.5" /></svg>}
                </span>
                <span className="min-w-0 flex-1">{toast.text}</span>
                <button type="button" aria-label={t("Затвори")} onClick={() => setToast(null)}
                    className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-white/10 hover:text-white">
                    <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>
            </div>}
        </div>
    );
    return [element, show];
}
