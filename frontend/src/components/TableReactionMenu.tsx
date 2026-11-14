import { useEffect, useId, useRef, useState } from "react";
import { tableReactions } from "../services/callouts";
import type { TableReaction } from "../services/callouts";
import { localizedError } from "../services/localization";

export default function TableReactionMenu({ disabled, cutting, choosingBid, clearingDropButton, onSend }: {
    disabled: boolean;
    cutting: boolean;
    choosingBid: boolean;
    clearingDropButton: boolean;
    onSend: (reaction: TableReaction) => Promise<void>;
}) {
    const panelId = useId();
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const visible = open && !disabled;
    const panelOffset = cutting ? "bottom-[81px]" : clearingDropButton ? "bottom-[230px]" : "bottom-[176px]";

    useEffect(() => {
        if (!visible) return;

        function dismissOutside(event: PointerEvent) {
            if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
        }

        function dismissOnEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") return;
            setOpen(false);
            trigger.current?.focus();
        }

        document.addEventListener("pointerdown", dismissOutside);
        document.addEventListener("keydown", dismissOnEscape);
        return () => {
            document.removeEventListener("pointerdown", dismissOutside);
            document.removeEventListener("keydown", dismissOnEscape);
        };
    }, [visible]);

    async function send(reaction: TableReaction) {
        if (sending || disabled) return;
        setSending(true);
        setError(null);
        try {
            await onSend(reaction);
            setOpen(false);
            if (root.current?.contains(document.activeElement)) trigger.current?.focus();
        } catch (error) {
            setError(localizedError(error));
        } finally {
            setSending(false);
        }
    }

    return (
        <div ref={root} className={`pointer-events-none absolute inset-x-2 bottom-2 z-20 sm:right-auto sm:bottom-4 sm:left-4 ${choosingBid ? "max-sm:hidden" : ""}`}>
            <button ref={trigger} type="button" aria-label="Реакции" aria-expanded={visible}
                aria-controls={visible ? panelId : undefined} disabled={disabled}
                onClick={() => { setError(null); setOpen(value => !value); }}
                className="pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-full border border-white/20 bg-[#0b3026] text-xl font-bold leading-none text-[#f5d99c] shadow-md hover:bg-[#184838] disabled:opacity-50">
                <span aria-hidden="true">⋯</span>
            </button>
            {visible && <div id={panelId} role="group" aria-label="Реакции и бързи реплики"
                className={`pointer-events-auto absolute left-1/2 w-56 -translate-x-1/2 rounded-xl border border-white/20 bg-[#102b23] p-2 text-[#fff9eb] shadow-xl sm:bottom-full sm:left-0 sm:mb-2 sm:w-44 sm:translate-x-0 ${panelOffset}`}>
                <div className="grid grid-cols-4 gap-1">
                    {tableReactions.slice(0, 4).map(reaction => (
                        <button key={reaction.id} type="button" aria-label={reaction.label} title={reaction.label}
                            disabled={sending} onClick={() => void send(reaction.id)}
                            className="grid h-10 cursor-pointer place-items-center rounded-md text-xl hover:bg-white/10 disabled:opacity-50">
                            {reaction.text}
                        </button>
                    ))}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1 border-t border-white/15 pt-1 sm:block">
                    {tableReactions.slice(4).map(reaction => (
                        <button key={reaction.id} type="button" disabled={sending} onClick={() => void send(reaction.id)}
                            className="block min-h-10 w-full cursor-pointer rounded-md px-1 text-center text-sm font-medium hover:bg-white/10 disabled:opacity-50 sm:px-2 sm:text-left">
                            {reaction.text}
                        </button>
                    ))}
                </div>
                {error && <p role="status" className="px-2 py-1 text-xs text-rose-200">{error}</p>}
            </div>}
        </div>
    );
}
