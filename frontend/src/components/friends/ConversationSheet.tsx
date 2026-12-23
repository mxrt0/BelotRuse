import { useEffect, useRef, useState } from "react";
import Sheet from "../ui/Sheet";
import { loadDirectMessages, markDirectRead, onDirectMessage, sendDirectMessage, setOpenChat, useSocial } from "../../services/social";
import { mergeMessages, messageMaxLength, messageRetentionDays, messageTime } from "../../services/messages";
import type { DirectMessage } from "../../services/messages";
import type { FriendPerson } from "../../services/friends";

const pageSize = 50;

/**
 * Messages with one friend, in a sheet (a bottom sheet on phones, a panel on wider screens). Text is shown
 * as plain text. Messages are kept for 30 days and disappear for both if either ends the friendship or blocks.
 */
export default function ConversationSheet({ friend, onClose }: { friend: FriendPerson; onClose: () => void }) {
    const [messages, setMessages] = useState<DirectMessage[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [more, setMore] = useState(false);
    const [draft, setDraft] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const list = useRef<HTMLDivElement>(null);
    const stick = useRef(true);

    const { ready } = useSocial();
    const loaded = useRef(false);

    // Loaded on opening, and again when a lost connection returns, for messages that came meanwhile.
    useEffect(() => {
        if (loaded.current && !ready) return;
        let live = true;
        void loadDirectMessages(friend.id).then(page => {
            if (!live) return;
            if (page === null) { if (!loaded.current) setFailed(true); return; }
            setFailed(false);
            setMessages(current => mergeMessages(current ?? [], page));
            if (!loaded.current) setMore(page.length === pageSize);
            loaded.current = true;
            void markDirectRead(friend.id);
        });
        return () => { live = false; };
    }, [friend.id, ready]);

    useEffect(() => {
        setOpenChat(friend.id);
        const stop = onDirectMessage(message => {
            if (message.fromId !== friend.id && message.toId !== friend.id) return;
            stick.current = true;
            setMessages(current => mergeMessages(current ?? [], [message]));
        });
        return () => { stop(); setOpenChat(null); };
    }, [friend.id]);

    // Follow the newest message unless the player scrolled up to read older ones.
    useEffect(() => {
        if (stick.current && list.current) list.current.scrollTop = list.current.scrollHeight;
    }, [messages]);

    async function older() {
        const first = messages?.[0];
        if (!first) return;
        const page = await loadDirectMessages(friend.id, first.id);
        if (!page) return;
        stick.current = false;
        setMessages(current => mergeMessages(current ?? [], page));
        setMore(page.length === pageSize);
    }

    async function send() {
        const sent = draft;
        if (!sent.trim() || sending) return;
        setSending(true);
        const result = await sendDirectMessage(friend.id, sent.trim());
        setSending(false);
        if ("error" in result) { setError(result.error); return; }
        setError(null);
        stick.current = true;
        setMessages(current => mergeMessages(current ?? [], [result.message]));
        setDraft(current => current.startsWith(sent) ? current.slice(sent.length).trimStart() : current);
    }

    const left = messageMaxLength - draft.length;
    return <Sheet title={friend.name} onClose={onClose}>
        <div ref={list} role="log" aria-label={`Съобщения с ${friend.name}`} onScroll={event => {
            const box = event.currentTarget;
            stick.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        }} className="-mx-5 h-[min(50dvh,26rem)] overflow-y-auto overscroll-contain px-5">
            {failed ? <p className="pt-10 text-center text-sm text-[#a9b8af]">Съобщенията не се заредиха. Можеш да пишеш само на приятели.</p>
                : messages === null ? <p className="pt-10 text-center text-sm text-[#8fa197]">Зареждане…</p>
                    : messages.length === 0 ? <p className="mx-auto max-w-xs pt-10 text-center text-sm leading-6 text-[#a9b8af]">
                        Още нямаш съобщения. Пазим ги {messageRetentionDays} дни и ги виждате само вие двамата.
                    </p>
                        : <ol className="flex flex-col gap-1.5 pb-2">
                            {more && <li className="self-center"><button type="button" onClick={() => void older()}
                                className="min-h-9 cursor-pointer rounded-full px-3 text-xs text-[#a9b8af] transition hover:bg-white/5 hover:text-white">По-стари съобщения</button></li>}
                            {messages.map((message, index) => {
                                const mine = message.fromId !== friend.id;
                                const previous = messages[index - 1];
                                const gap = !previous || Date.parse(message.sentUtc) - Date.parse(previous.sentUtc) > 5 * 60_000;
                                return <li key={message.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                                    {gap && <span className="my-1 self-center text-[11px] text-[#8fa197]">{messageTime(message.sentUtc)}</span>}
                                    <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm ${mine
                                        ? "rounded-br-md bg-[#e5be78]/20 text-[#f6f4eb]" : "rounded-bl-md bg-white/[0.07] text-[#f6f4eb]"}`}>{message.text}</p>
                                </li>;
                            })}
                        </ol>}
        </div>
        {!failed && <form className="-mx-5 mt-2 border-t border-white/10 px-5 pt-3" onSubmit={event => { event.preventDefault(); void send(); }}>
            {error && <p role="alert" className="mb-1.5 text-xs text-red-300">{error}</p>}
            <div className="flex items-end gap-2">
                <label className="sr-only" htmlFor="dm-text">Съобщение до {friend.name}</label>
                <textarea id="dm-text" rows={1} value={draft} maxLength={messageMaxLength} placeholder="Напиши съобщение…"
                    onChange={event => { setDraft(event.target.value); if (error) setError(null); }}
                    onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }}
                    className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-base text-[#f6f4eb] placeholder:text-[#8a9e93] focus:border-[#e5be78]/60 focus:outline-none sm:text-sm" />
                <button type="submit" disabled={!draft.trim() || sending}
                    className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-not-allowed disabled:opacity-40">
                    Изпрати
                </button>
            </div>
            {left <= 60 && <p className={`mt-1 text-right text-[11px] ${left <= 15 ? "text-red-300" : "text-[#8fa197]"}`}>Остават {left} знака</p>}
        </form>}
    </Sheet>;
}
