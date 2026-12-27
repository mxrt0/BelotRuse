import { useEffect, useId, useRef, useState } from "react";
import { quickChats, tableEmojis } from "../services/callouts";
import type { TableReaction } from "../services/callouts";
import { localizedError } from "../services/localization";
import AnimatedEmoji from "./AnimatedEmoji";
import { useAccount } from "../services/account";
import { t } from "../services/i18n";

const menus = [
    { id: "emoji", label: t("Емотикони") },
    { id: "chat", label: t("Бързи реплики") }
] as const;

export default function TableReactionMenu({ disabled, cutting, promptOpen, clearingDropButton, premium = false, onSend }: {
    disabled: boolean;
    cutting: boolean;
    /** A prompt the player must answer (a declaration) is open: fold the panel away so it can't cover it. The buttons stay. */
    promptOpen: boolean;
    clearingDropButton: boolean;
    /** This seat is premium (from the server): the premium pack is unlocked. */
    premium?: boolean;
    onSend: (reaction: TableReaction) => Promise<void>;
}) {
    const panelId = useId();
    // The pack is shown locked only where accounts exist, since that is where premium can be had.
    const accounts = useAccount().status;
    const packShown = premium || accounts === "guest" || accounts === "signedIn";
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState<typeof menus[number]["id"] | null>(null);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const visible = open !== null && !disabled;
    const [hadPrompt, setHadPrompt] = useState(promptOpen);
    if (promptOpen !== hadPrompt) {
        setHadPrompt(promptOpen);
        if (promptOpen) setOpen(null);
    }

    const panelOffset = cutting ? "bottom-[81px]" : clearingDropButton ? "bottom-[230px]" : "bottom-[176px]";

    useEffect(() => {
        if (!visible) return;

        function dismissOutside(event: PointerEvent) {
            if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(null);
        }

        function dismissOnEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") return;
            setOpen(null);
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
            setOpen(null);
            if (root.current?.contains(document.activeElement)) trigger.current?.focus();
        } catch (error) {
            setError(localizedError(error));
        } finally {
            setSending(false);
        }
    }

    return (
        <div ref={root} className={`pointer-events-none absolute inset-x-2 bottom-2 z-40 sm:right-auto sm:bottom-4 sm:left-4`}>
            <div className="flex gap-1">
                {menus.map(menu => (
                    <button key={menu.id} type="button" aria-label={menu.label} aria-expanded={visible && open === menu.id}
                        aria-controls={visible && open === menu.id ? panelId : undefined} disabled={disabled || sending}
                        onClick={event => {
                            trigger.current = event.currentTarget;
                            setError(null);
                            setOpen(value => value === menu.id ? null : menu.id);
                        }}
                        className="pointer-events-auto grid size-10 cursor-pointer place-items-center rounded-full border border-white/20 bg-[var(--felt-panel)] text-gold-400 shadow-md hover:bg-[var(--felt-panel-hover)] aria-expanded:bg-[var(--felt-panel-active)] disabled:opacity-50">
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            {menu.id === "emoji"
                                ? <><circle cx="12" cy="12" r="8.5" /><path d="M8 13.5a4.5 4.5 0 0 0 8 0M9 9h.01M15 9h.01" /></>
                                : <path d="M20 5H4v12h4v3l4-3h8ZM8 9h8m-8 4h5" />}
                        </svg>
                    </button>
                ))}
            </div>
            {visible && <div id={panelId} role="group" aria-label={open === "emoji" ? t("Емотикони") : t("Бързи реплики")}
                className={`pointer-events-auto absolute left-1/2 w-max max-w-full -translate-x-1/2 rounded-xl border border-white/20 bg-[var(--felt-menu)] p-1.5 text-paper shadow-xl sm:bottom-full sm:left-0 sm:mb-2 sm:translate-x-0 ${open === "chat" ? "sm:max-lg:mb-[172px] sm:max-lg:max-w-[min(27rem,calc(100vw-4rem))] lg:max-w-[17.5rem]" : "sm:max-w-none"} ${panelOffset}`}>
                {open === "emoji" ? <div className="flex flex-wrap justify-center sm:gap-0.5">
                    {tableEmojis.filter(reaction => !("premium" in reaction) || packShown).map(reaction => {
                        const locked = "premium" in reaction && !premium;
                        return <button key={reaction.id} type="button" aria-label={locked ? t("{label} (премиум)", { label: reaction.label }) : reaction.label}
                            title={locked ? t("{label} · премиум", { label: reaction.label }) : reaction.label}
                            disabled={sending || locked} onClick={() => void send(reaction.id)}
                            className="relative grid size-[34px] cursor-pointer sm:size-9 place-items-center rounded-md enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50">
                            {locked ? <span aria-hidden="true" className="text-[1.6rem] leading-none grayscale">{reaction.text}</span> : <AnimatedEmoji id={reaction.id} />}
                            {locked && <span aria-hidden="true" className="absolute bottom-0 right-0 text-[10px] leading-none">🔒</span>}
                        </button>;
                    })}
                </div> : <div className="flex flex-wrap justify-center gap-1">
                    {quickChats.map(reaction => (
                        <button key={reaction.id} type="button" disabled={sending} onClick={() => void send(reaction.id)}
                            className="min-h-7 cursor-pointer whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-2.5 text-xs font-medium hover:bg-white/15 disabled:opacity-50 sm:min-h-8 sm:text-sm">
                            {reaction.text}
                        </button>
                    ))}
                </div>}
                {error && <p role="status" className="px-2 py-1 text-xs text-rose-200">{error}</p>}
            </div>}
        </div>
    );
}
