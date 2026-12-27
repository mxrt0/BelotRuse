import { useEffect } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLatest } from "../../hooks/useLatest";
import { useReturnFocus } from "../../hooks/useReturnFocus";
import { t } from "../../services/i18n";

/**
 * The dimmed backdrop behind the account dialogs; a click on it or Escape closes them. It is drawn on the body because the
 * topbar's backdrop blur would otherwise hold a fixed element inside the bar.
 */
export default function DialogOverlay({ onClose, children }: { onClose: () => void; children: ReactNode }) {
    useReturnFocus();
    const close = useLatest(onClose);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [close]);
    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
            <button type="button" aria-label={t("Затвори")} tabIndex={-1} onClick={onClose}
                className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]" />
            {children}
        </div>, document.body);
}
