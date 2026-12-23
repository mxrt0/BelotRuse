import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The dimmed backdrop behind the account dialogs; a click on it closes them. It is drawn on the body because the
 * topbar's backdrop blur would otherwise hold a fixed element inside the bar.
 */
export default function DialogOverlay({ onClose, children }: { onClose: () => void; children: ReactNode }) {
    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
            <button type="button" aria-label="Затвори" tabIndex={-1} onClick={onClose}
                className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]" />
            {children}
        </div>, document.body);
}
