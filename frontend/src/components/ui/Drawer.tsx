import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLatest } from "../../hooks/useLatest";

/**
 * A panel that slides in from the left or right edge, for the phone menu and the lobby's side column.
 * Escape and the backdrop close it; focus moves in and returns afterwards. Safe-area insets are kept clear.
 */
export default function Drawer({ title, heading, headerAction, side = "left", onClose, children, footer }: {
    title: string;
    /** Drawn in place of the title, which screen readers still get. */
    heading?: ReactNode;
    /** Sits beside the close button. */
    headerAction?: ReactNode;
    side?: "left" | "right";
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
}) {
    const panel = useRef<HTMLDivElement>(null);
    const titleId = useId();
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
        <div className="fixed inset-0 z-[70]">
            <button type="button" aria-label="Затвори" tabIndex={-1} onClick={onClose}
                className="sheet-backdrop absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]" />
            <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
                className={`${side === "left" ? "drawer-left left-0 border-r pl-[env(safe-area-inset-left)]" : "drawer-right right-0 border-l pr-[env(safe-area-inset-right)]"} absolute inset-y-0 flex w-[min(20rem,86vw)] flex-col border-white/10 bg-[radial-gradient(ellipse_at_top_left,#1b3f30_0%,#0f1b16_55%)] text-ink shadow-[0_0_60px_#00000090] outline-none`}>
                <div className="flex h-[calc(4rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-white/[0.06] pl-4 pr-3 pt-[env(safe-area-inset-top)]">
                    {heading && <div aria-hidden="true" className="mr-auto">{heading}</div>}
                    <h2 id={titleId} className={heading ? "sr-only" : "mr-auto text-base font-semibold"}>{title}</h2>
                    {headerAction}
                    <button type="button" aria-label="Затвори" onClick={onClose}
                        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[0.06] text-soft transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-gold-400">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-3">{children}</div>
                {footer && <div className="shrink-0 border-t border-white/[0.06] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
            </div>
        </div>,
        document.body);
}
