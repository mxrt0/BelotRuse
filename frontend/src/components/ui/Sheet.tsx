import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLatest } from "../../hooks/useLatest";
import { t } from "../../services/i18n";

/** A bottom sheet on phones and a centred panel on wider screens. Escape, the backdrop and the handle close it. */
export default function Sheet({ title, wide = false, onClose, children }: { title: string; wide?: boolean | "extra"; onClose: () => void; children: ReactNode }) {
    const panel = useRef<HTMLDivElement>(null);
    const titleId = useId();
    // Focus the panel once, when the sheet opens; re-running on each new onClose would steal focus from its fields.
    const close = useLatest(onClose);

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        panel.current?.focus();
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
        document.addEventListener("keydown", onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = overflow;
            previous?.focus?.();
        };
    }, [close]);

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6">
            <button type="button" aria-label={t("Затвори")} tabIndex={-1} onClick={onClose}
                className="sheet-backdrop absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]" />
            <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
                className={`sheet-panel relative max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border-t border-white/10 bg-felt-900 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 text-ink shadow-[0_-20px_60px_#00000080] outline-none ${wide === "extra" ? "sm:max-w-2xl" : wide ? "sm:max-w-lg" : "sm:max-w-md"} sm:rounded-2xl sm:border sm:pt-5`}>
                <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/15 sm:hidden" />
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
                    <button type="button" aria-label={t("Затвори")} onClick={onClose}
                        className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[0.06] text-soft transition hover:bg-white/10 hover:text-white">
                        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                    </button>
                </div>
                {children}
            </div>
        </div>,
        document.body);
}
