import { useEffect, useId, useMemo, useRef, useState } from "react";
import { chatMaxLength, chatTime, groupChat } from "../../services/chat";
import type { ChatMessage, ChatNotice } from "../../services/chat";
import { t } from "../../services/i18n";

const chatIcon = <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 5h16v11H9l-5 4Z" /><path d="M8 9h8M8 12h5" />
</svg>;

/** The room bar's chat button, with the number of unread lines while the chat is closed. */
export function ChatButton({ open, unread, onToggle, className = "size-9" }: { open: boolean; unread: number; onToggle: () => void; className?: string }) {
    const label = open ? t("Скрий чата") : unread ? t("Чат на масата, {unread} нови", { unread }) : t("Чат на масата");
    return <button type="button" onClick={onToggle} aria-label={label} title={label} aria-pressed={open}
        className={`relative grid ${className} shrink-0 cursor-pointer place-items-center rounded-lg transition hover:bg-white/5 hover:text-white ${open ? "text-gold-400" : "text-muted"}`}>
        {chatIcon}
        {!open && unread > 0 && <span aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold-500 px-1 text-[10px] font-bold leading-none text-felt-950">
            {unread > 9 ? "9+" : unread}
        </span>}
    </button>;
}

/**
 * "Чат на масата": a right column on wide screens (xl and up) and a bottom sheet over the table below that.
 * Messages are plain text nodes, never HTML. Hidden players (muted or blocked) are left out by `hidden`.
 */
export default function TableChat({ open, onClose, messages, notices, mySeat, canWrite, hidden, onSend }: {
    open: boolean;
    onClose: () => void;
    messages: readonly ChatMessage[];
    notices: readonly ChatNotice[];
    /** Your seat as the server writes it ("North", "0"), or null for spectators. */
    mySeat: string | null;
    canWrite: boolean;
    hidden?: (seat: string, name: string) => boolean;
    onSend: (text: string) => Promise<string | null>;
}) {
    const titleId = useId();
    const [draft, setDraft] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const list = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLTextAreaElement>(null);

    const shown = useMemo(() => hidden ? messages.filter(message => message.seat === mySeat || !hidden(message.seat, message.name)) : messages,
        [messages, hidden, mySeat]);
    const items = useMemo(() => groupChat(shown, notices, mySeat), [shown, notices, mySeat]);

    // Keep the newest line in view when one arrives or the chat opens.
    useEffect(() => {
        if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
    }, [open, items]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !window.matchMedia("(min-width: 80rem)").matches) onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    if (!open) return null;

    async function submit() {
        const sent = draft;
        const text = sent.trim();
        if (!text || sending) return;
        setSending(true);
        const failed = await onSend(text);
        setSending(false);
        setError(failed);
        // Keep anything typed while the message was on its way.
        if (!failed) setDraft(current => current.startsWith(sent) ? current.slice(sent.length).trimStart() : current);
        input.current?.focus();
    }

    const left = chatMaxLength - draft.length;
    return <>
        <button type="button" aria-label={t("Затвори чата")} tabIndex={-1} onClick={onClose}
            className="fixed inset-0 z-[65] cursor-default bg-black/40 xl:hidden" />
        <aside role="complementary" aria-labelledby={titleId}
            className="chat-panel fixed inset-x-0 bottom-0 z-[66] flex h-[70dvh] flex-col rounded-t-2xl border-t border-white/10 bg-felt-900 text-ink shadow-[0_-20px_60px_#00000080] xl:inset-x-auto xl:bottom-3 xl:right-3 xl:top-3 xl:h-auto xl:w-[18.75rem] xl:rounded-2xl xl:border xl:border-white/[0.09] xl:bg-[#111a16] xl:shadow-[0_16px_40px_#0007]">
            <div aria-hidden="true" className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-white/15 xl:hidden" />
            <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-2 xl:border-b xl:border-white/[0.07]">
                <h2 id={titleId} className="font-semibold">{t("Чат на масата")}</h2>
                <button type="button" aria-label={t("Затвори чата")} onClick={onClose}
                    className="grid size-10 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-white/10 hover:text-white">
                    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>
            </header>

            <div ref={list} role="log" aria-live="polite" aria-label={t("Съобщения")}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 xl:pt-3">
                {items.length === 0
                    ? <p className="mt-6 text-center text-sm text-muted">{canWrite ? t("Още няма съобщения. Кажи здрасти на масата.") : t("Още няма съобщения.")}</p>
                    : <ol className="flex flex-col gap-2">
                        {items.map(item => item.kind === "notice"
                            ? <li key={item.key} className="text-center text-xs italic text-muted xl:self-center xl:rounded-md xl:bg-black/25 xl:px-2.5 xl:py-1 xl:not-italic">{item.text}</li>
                            : <li key={item.key} className={`flex flex-col gap-1 ${item.mine ? "items-end" : "items-start"}`}>
                                {item.time !== null && <span className="self-center text-[11px] text-muted">{chatTime(item.time)}</span>}
                                {!item.mine && <span className="px-1 text-xs font-semibold text-gold-400">{item.name}</span>}
                                {item.messages.map(message => <p key={message.id}
                                    className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm ${item.mine ? "rounded-br-md bg-gold-500/20 text-ink" : "rounded-bl-md bg-white/[0.07]"}`}>
                                    {message.text}
                                </p>)}
                            </li>)}
                    </ol>}
            </div>

            <form className="shrink-0 border-t border-white/10 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                onSubmit={event => { event.preventDefault(); void submit(); }}>
                {error && <p role="alert" className="mb-1.5 px-1 text-xs text-red-300">{error}</p>}
                {canWrite ? <div className="flex items-end gap-2">
                    <label className="sr-only" htmlFor={`${titleId}-text`}>{t("Съобщение")}</label>
                    <textarea id={`${titleId}-text`} ref={input} rows={1} value={draft} maxLength={chatMaxLength}
                        onChange={event => { setDraft(event.target.value); if (error) setError(null); }}
                        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); } }}
                        placeholder={t("Напиши съобщение…")}
                        className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-gold-500/60 focus:outline-none sm:text-sm" />
                    <button type="submit" disabled={!draft.trim() || sending}
                        className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-gold-500 px-4 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40">
                        {t("Изпрати")}
                    </button>
                </div> : <p className="px-1 py-2 text-center text-xs text-muted">{t("Зрителите могат само да четат чата.")}</p>}
                {canWrite && left <= 40 && <p className={`mt-1 px-1 text-right text-[11px] ${left <= 10 ? "text-red-300" : "text-muted"}`}>{t("Остават {left} знака", { left })}</p>}
            </form>
        </aside>
    </>;
}
