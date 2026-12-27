import SiteTopbar from "./ui/SiteTopbar";
import { SignInCard } from "./ui/EmptyState";
import { compactOutline, compactPrimary, pageTitle, sectionTitle } from "./ui/styles";
import { useCallback, useEffect, useId, useState } from "react";
import { LoadingBlock } from "./ui/Loading";
import type { ReactNode } from "react";
import { useAccount } from "../services/account";
import { defaultLook } from "../services/appearance";
import { useSettings } from "../services/settings";
import { acceptFriend, blockPlayer, removeFriend, requestFriend, useSocial } from "../services/social";
import { brand } from "../services/brand";
import {
    addCodeFromHash, cleanFriendCode, friendCodeLength, friendLink, groupFriends, presenceLabel, requestResultText, spacedCode
} from "../services/friends";
import type { FriendPerson, FriendPresence, FriendRequestResult } from "../services/friends";
import { tableHash } from "../services/invite";
import { track } from "../services/monitoring";
import { playerHash } from "../services/players";
import PlayerAvatar from "./PlayerAvatar";
import SuitIcon from "./SuitIcon";
import { useToast } from "./Toast";
import RankBadge from "./ui/RankBadge";
import Sheet from "./ui/Sheet";
import ConversationSheet from "./friends/ConversationSheet";
import { messageTime } from "../services/messages";
import type { Conversation } from "../services/messages";
import { t } from "../services/i18n";

type ShowToast = (tone: "ok" | "error", text: string) => void;

export default function FriendsPage() {
    const account = useAccount();
    const social = useSocial();
    const [toast, showToast] = useToast();
    const [adding, setAdding] = useState(false);
    const [linkCode, setLinkCode] = useState(() => addCodeFromHash(window.location.hash));
    const [selected, setSelected] = useState<FriendPerson | null>(null);
    const closeAdd = useCallback(() => setAdding(false), []);
    const closeLink = useCallback(() => {
        setLinkCode(null);
        window.history.replaceState(null, "", "#/friends");
    }, []);
    const closeFriend = useCallback(() => setSelected(null), []);
    // A friend whose conversation is open; "#/friends?chat=ID" (the new-message card) opens one too.
    const [chatting, setChatting] = useState<string | null>(() => chatFromHash(window.location.hash));
    const closeChat = useCallback(() => {
        setChatting(null);
        if (chatFromHash(window.location.hash)) window.history.replaceState(null, "", "#/friends");
    }, []);

    useEffect(() => { window.scrollTo(0, 0); }, []);
    useEffect(() => {
        const onHash = () => {
            setLinkCode(addCodeFromHash(window.location.hash));
            const chat = chatFromHash(window.location.hash);
            if (chat) setChatting(chat);
        };
        window.addEventListener("hashchange", onHash);
        return () => window.removeEventListener("hashchange", onHash);
    }, []);

    const data = social.data;
    const groups = groupFriends(data?.friends ?? [], social.presence);
    const around = [...groups.playing, ...groups.online];
    // Someone who wrote comes first, whether online or not, and leaves that place once their message is read.
    const conversations = new Map(social.conversations.map(conversation => [conversation.friendId, conversation]));
    const waiting = (friend: FriendPerson) => (conversations.get(friend.id)?.unread ?? 0) > 0;
    const unread = social.conversations.flatMap(({ friendId }) => data?.friends.filter(friend => friend.id === friendId && waiting(friend)) ?? []);
    const read = (friends: FriendPerson[]) => friends.filter(friend => !waiting(friend));
    const nothingYet = !!data && data.friends.length === 0 && data.incoming.length === 0 && data.outgoing.length === 0;
    const chatFriend = chatting ? data?.friends.find(friend => friend.id === chatting) ?? null : null;

    return (
        <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-16 text-ink">
            <SiteTopbar active="friends" />
            <div className="mx-auto max-w-md px-4 sm:px-7 lg:max-w-page lg:px-8">
                <div className="relative mt-6 flex min-h-11 items-center justify-center lg:justify-start">
                    <h1 className={pageTitle}>{t("Приятели")}</h1>
                    {account.status === "signedIn" && <button type="button" onClick={() => setAdding(true)} aria-label={t("Добави приятел")}
                        className="absolute right-0 grid size-11 lg:hidden cursor-pointer place-items-center rounded-full bg-gold-500 text-felt-950 shadow-[0_6px_20px_#e5be7840] transition hover:bg-gold-400">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 4.5v11M4.5 10h11" /></svg>
                    </button>}
                </div>

                {account.status === "loading" && <LoadingBlock className="py-16" />}
                {account.status === "off" && <Notice title={t("Приятелите не са достъпни в момента")} />}
                {account.status === "guest" && <SignInCard className="mt-6 lg:py-16" title={t("Играй с приятелите си")} text={t("Влез, за да ги добавяш и каниш на маса.")} />}

                {account.status === "signedIn" && <div className="lg:mt-5 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-6">
                    <div className="lg:grid lg:gap-4">
                    <CallingCard code={data?.code ?? null} onShare={() => void shareCode(data?.code, showToast)} onCopy={() => void copyCode(data?.code, showToast)} />
                    {data && <section aria-label={t("Добави приятел")} className="hidden rounded-2xl border border-gold-500/30 bg-felt-900/90 p-5 lg:block">
                        <h2 className="font-semibold">{t("Добави приятел")}</h2>
                        <AddByCode key={data.friends.length + data.outgoing.length} inline onToast={showToast} onDone={() => { /* the page updates itself */ }} ownCode={data.code} />
                    </section>}
                    </div>

                    <div className="min-w-0">
                    {!social.loaded && <LoadingBlock className="py-12" />}
                    {social.loaded && !data && <Notice title={t("Приятелите не се заредиха")} text={t("Провери връзката и опресни страницата.")} />}

                    {data && <div className="lg:grid lg:gap-4">
                        {data.incoming.length > 0 && <Requests people={data.incoming} onToast={showToast} />}

                        <div className="lg:rounded-2xl lg:border lg:border-white/[0.08] lg:bg-felt-900/90 lg:p-5 lg:flex lg:flex-col lg:gap-5">
                        {around.length > 0 && <section aria-label={t("Сега онлайн")} className="mt-7 lg:hidden">
                            <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                                {around.map(friend => <li key={friend.id} className="shrink-0">
                                    <button type="button" onClick={() => setSelected(friend)} className="flex w-[68px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl text-center">
                                        <PresenceRing presence={social.presence[friend.id]}>
                                            <PlayerAvatar avatar={friend.avatar ?? undefined} color={friend.color ?? undefined} photo={friend.photo} className="rounded-full border-0" />
                                        </PresenceRing>
                                        <span className="w-full truncate text-xs text-soft">{friend.name}</span>
                                    </button>
                                </li>)}
                            </ul>
                        </section>}

                        {nothingYet && <EmptyFriends onShare={() => void shareCode(data.code, showToast)} onAdd={() => setAdding(true)} />}
                        {/* Requests are waiting, so the full empty screen stays away, but the list still says why it is empty. */}
                        {!nothingYet && data.friends.length === 0 && <p className="mt-8 text-center font-medium lg:mt-0 lg:py-8">{t("Още нямаш приятели")}</p>}

                        {[
                            { title: t("Нови съобщения"), friends: unread, counted: false },
                            { title: t("На маса"), friends: read(groups.playing) },
                            { title: t("Онлайн"), friends: read(groups.online) },
                            { title: t("Офлайн"), friends: read(groups.offline) }
                        ].map(group => <FriendGroup key={group.title} {...group} presence={social.presence} conversations={conversations} onChat={setChatting} onOpen={setSelected} />)}
                        </div>

                        {data.suggestions.length > 0 && <section className="mt-9 lg:mt-0 lg:rounded-2xl lg:border lg:border-white/[0.08] lg:bg-felt-900/90 lg:p-5">
                            <h2 className="text-sm font-semibold text-soft">{t("Играхте заедно")}</h2>
                            <Suggestions people={data.suggestions} onToast={showToast} />
                        </section>}

                        {data.outgoing.length > 0 && <section className="mt-9 lg:mt-0 lg:rounded-2xl lg:border lg:border-white/[0.08] lg:bg-felt-900/90 lg:p-5">
                            <h2 className="text-sm font-semibold text-soft">{t("Изпратени покани")}</h2>
                            <ul className="mt-2">
                                {data.outgoing.map(person => <li key={person.id} className="flex items-center gap-3 py-2">
                                    <span className="size-10 shrink-0 opacity-80"><PlayerAvatar avatar={person.avatar ?? undefined} color={person.color ?? undefined} photo={person.photo} className="rounded-full" /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm">{person.name}</span>
                                        <span className="block text-xs text-muted">{t("Чака отговор")}</span>
                                    </span>
                                    <button type="button" onClick={() => void removeFriend(person.id)}
                                        className="min-h-10 cursor-pointer rounded-xl px-3.5 text-sm text-soft transition hover:bg-white/5 hover:text-white">{t("Отмени")}</button>
                                </li>)}
                            </ul>
                        </section>}
                    </div>}
                    </div>
                </div>}
            </div>

            {adding && <Sheet title={t("Добави приятел")} onClose={closeAdd}>
                <AddByCode onToast={showToast} onDone={closeAdd} ownCode={data?.code ?? ""} />
                {data && data.suggestions.length > 0 && <div className="mt-7">
                    <h3 className="text-sm font-semibold text-soft">{t("Играхте заедно")}</h3>
                    <Suggestions people={data.suggestions} onToast={showToast} />
                </div>}
            </Sheet>}
            {account.status === "signedIn" && linkCode && <Sheet title={t("Добави приятел")} onClose={closeLink}>
                <AddByCode onToast={showToast} onDone={closeLink} ownCode={data?.code ?? ""} initialCode={linkCode} />
            </Sheet>}
            {selected && <Sheet title={selected.name} onClose={closeFriend}>
                <FriendDetails friend={selected} presence={social.presence[selected.id]} onToast={showToast} onDone={closeFriend}
                    onMessage={() => { setSelected(null); setChatting(selected.id); }} />
            </Sheet>}
            {chatFriend && <ConversationSheet friend={chatFriend} onClose={closeChat} />}
            {toast}
        </main>
    );
}

function chatFromHash(hash: string): string | null {
    const query = hash.split("?")[1];
    return query ? new URLSearchParams(query).get("chat") : null;
}

async function shareCode(code: string | null | undefined, showToast: ShowToast) {
    if (!code) return;
    const url = friendLink(code, window.location);
    track("friend_code_shared");
    if (navigator.share) {
        try { await navigator.share({ title: brand.name, text: t("Добави ме за приятел в {name}. Кодът ми е {spacedCode}.", { name: brand.name, spacedCode: spacedCode(code) }), url }); return; }
        catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); showToast("ok", t("Линкът за приятелство е копиран.")); }
    catch { showToast("error", t("Линкът не беше копиран. Копирай кода ръчно.")); }
}

async function copyCode(code: string | null | undefined, showToast: ShowToast) {
    if (!code) return;
    try { await navigator.clipboard.writeText(code); showToast("ok", t("Кодът е копиран.")); }
    catch { showToast("error", t("Кодът не беше копиран. Копирай го ръчно.")); }
}

/** The player's friend code printed on an ivory card, the one thing on this page meant to be shown to someone. */
function CallingCard({ code, onShare, onCopy }: { code: string | null; onShare: () => void; onCopy: () => void }) {
    const account = useAccount();
    const settings = useSettings();
    const name = account.displayName || account.email?.split("@")[0] || t("Ти");
    return (
        <section aria-label={t("Твоят код за приятели")} className="mt-4 lg:mt-0 lg:rounded-2xl lg:border lg:border-white/[0.08] lg:bg-felt-900/90 lg:p-5">
            <div className="relative mx-auto max-w-[340px] [perspective:900px] lg:max-w-[240px]">
                <div aria-hidden="true" className="absolute inset-0 translate-x-2 translate-y-1.5 rotate-[3deg] rounded-2xl border border-[var(--back-border)] bg-[var(--back-bg)] shadow-lg" />
                <div className="calling-card relative aspect-[1.6] rounded-2xl bg-ink p-4 text-[#17362a] shadow-[0_18px_40px_#00000070] ring-1 ring-black/10">
                    <span aria-hidden="true" className="absolute left-3 top-2.5 flex flex-col items-center leading-none">
                        <span className="text-[15px] font-bold">A</span><SuitIcon suit="Spades" className="mt-0.5 size-3.5" />
                    </span>
                    <span aria-hidden="true" className="absolute bottom-2.5 right-3 flex rotate-180 flex-col items-center leading-none text-[#b3261e]">
                        <span className="text-[15px] font-bold">A</span><SuitIcon suit="Hearts" colored className="mt-0.5 size-3.5" />
                    </span>
                    <div className="flex h-full flex-col items-center justify-center text-center">
                        <span className="size-11 overflow-hidden rounded-full ring-2 ring-[#17362a]/15">
                            <PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} photo={account.photo} className="rounded-full border-0" />
                        </span>
                        <p className="mt-1.5 max-w-full truncate text-sm font-semibold">{name}</p>
                        <p className="selectable mt-2 font-mono text-[26px] font-bold leading-none tracking-[0.14em] tabular-nums text-[#0f2a20] sm:text-[28px] lg:text-[19px]">
                            {code ? spacedCode(code) : "···· ····"}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#55645c]">{t("Кодът ти за приятели")}</p>
                    </div>
                </div>
            </div>
            <div className="mx-auto mt-5 flex max-w-[340px] gap-2.5 lg:[&>button]:rounded-xl">
                <button type="button" disabled={!code} onClick={onShare}
                    className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gold-500 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:opacity-50">
                    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3v9M6.5 6.5 10 3l3.5 3.5M5 10v5.5A1.5 1.5 0 0 0 6.5 17h7a1.5 1.5 0 0 0 1.5-1.5V10" /></svg>
                    {t("Сподели линк")}
                </button>
                <button type="button" disabled={!code} onClick={onCopy}
                    className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/12 px-5 text-sm font-semibold text-ink transition hover:bg-white/5 disabled:opacity-50">
                    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><rect x="6.5" y="6.5" width="10" height="10" rx="2" /><path d="M13.5 6.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v7A1.5 1.5 0 0 0 5 13.5h1.5" /></svg>
                    {t("Копирай")}
                </button>
            </div>
        </section>
    );
}

function PresenceRing({ presence, size = "size-[60px]", children }: { presence: FriendPresence | undefined; size?: string; children: ReactNode }) {
    const playing = presence?.state === "playing";
    return (
        <span className={`relative grid shrink-0 place-items-center rounded-full p-[3px] ${size} ${playing
            ? "bg-[conic-gradient(from_200deg,#e5be78,#f5d99c,#c9913f,#e5be78)]" : "bg-emerald-400"}`}>
            <span className="h-full w-full rounded-full bg-felt-900 p-[2px]">{children}</span>
            {playing && <span aria-hidden="true" className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border-2 border-felt-900 bg-ink text-[#17362a]">
                {presence?.game === "poker"
                    ? <span className="size-3 rounded-full border-[2.5px] border-dashed border-[#b3261e]" />
                    : presence?.game === "santase"
                        ? <span className="text-[9px] font-black leading-none">66</span>
                        : <SuitIcon suit="Spades" className="size-3" />}
            </span>}
        </span>
    );
}

/** Friends under one heading. A row opens the conversation and shows its last message; ⋯ holds the rest. */
function FriendGroup({ title, friends, counted = true, presence, conversations, onChat, onOpen }: {
    title: string; friends: FriendPerson[]; counted?: boolean; presence: Record<string, FriendPresence>; conversations: ReadonlyMap<string, Conversation>;
    onChat: (id: string) => void; onOpen: (friend: FriendPerson) => void;
}) {
    if (friends.length === 0) return null;
    return (
        <section className="mt-8 lg:mt-0">
            <h2 className="flex items-baseline gap-2 text-sm font-semibold text-soft">
                {title}{counted && <span className="text-xs font-normal tabular-nums text-muted">{friends.length}</span>}
            </h2>
            <ul className="mt-1.5">
                {friends.map(friend => {
                    const status = presence[friend.id];
                    const conversation = conversations.get(friend.id);
                    const unread = conversation?.unread ?? 0;
                    const playing = status?.state === "playing" && status.game && status.roomCode;
                    return <li key={friend.id} className="flex items-center gap-1 lg:gap-2 lg:border-t lg:border-white/[0.06] lg:py-1">
                        <button type="button" onClick={() => onChat(friend.id)} title={t("Напиши на {name}", { name: friend.name })}
                            className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl px-1 py-2 text-left transition hover:bg-white/[0.04] lg:px-2">
                            <span className="relative size-12 shrink-0 lg:size-11">
                                <PlayerAvatar avatar={friend.avatar ?? undefined} color={friend.color ?? undefined} photo={friend.photo}
                                    className={`rounded-full ${status?.state === "offline" || !status ? "opacity-60 saturate-50" : ""}`} />
                                {status && status.state !== "offline" && <span aria-hidden="true"
                                    className={`absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-[2.5px] border-[#0f1a15] ${status.state === "online" ? "bg-emerald-400" : "bg-gold-500"}`} />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                    <span className="truncate text-[15px] font-medium">{friend.name}</span>
                                    {friend.rating != null && <RankBadge rating={friend.rating} className="shrink-0 scale-90" />}
                                </span>
                                {/* The heading and the dot already say online or offline, so a message takes that line. */}
                                <span className={`text-xs ${conversation && !playing ? "sr-only" : "block truncate"} ${status?.state === "playing" ? "text-gold-500" : status?.state === "online" ? "text-emerald-300" : "text-muted"}`}>
                                    {presenceLabel(status)}
                                </span>
                                {conversation && <span className={`block truncate text-[13px] leading-5 ${unread ? "font-medium text-ink" : "text-muted"}`}>
                                    {conversation.last.fromId === friend.id ? "" : t("Ти: ")}{conversation.last.text}
                                </span>}
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                                {conversation && <span className="text-[11px] tabular-nums text-muted">{messageTime(conversation.last.sentUtc)}</span>}
                                {unread > 0
                                    ? <span aria-label={t("{unread} непрочетени", { unread })} role="img" className="grid h-5 min-w-5 place-items-center rounded-full bg-gold-500 px-1.5 text-[11px] font-bold text-felt-950">{unread}</span>
                                    : !conversation && <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 text-muted transition group-hover:text-gold-400" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4.500h12a1.500 1.500 0 0 1 1.500 1.500v7a1.500 1.500 0 0 1-1.500 1.500H9l-3.500 3v-3H4A1.500 1.500 0 0 1 2.500 13V6A1.500 1.500 0 0 1 4 4.500Z" /></svg>}
                            </span>
                        </button>
                        {playing && <a href={tableHash(status.game!, status.roomCode!, status.started ? "watch" : "join")} aria-label={t("{word} на {name}", { word: status.started ? t("Наблюдавай масата") : t("Влез в масата"), name: friend.name })}
                            className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/[0.07] px-3.5 text-sm font-medium lg:border lg:border-gold-500/45 lg:bg-transparent text-ink transition hover:bg-white/[0.12]">
                            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 text-gold-500" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M2 10s3-5.500 8-5.500S18 10 18 10s-3 5.500-8 5.500S2 10 2 10Z" /><circle cx="10" cy="10" r="2.500" /></svg>
                            {status.started ? t("Наблюдавай") : t("Влез")}
                        </a>}
                        <button type="button" onClick={() => onOpen(friend)} aria-label={t("Още за {name}", { name: friend.name })} title={t("Профил, премахване и блокиране")}
                            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-soft transition hover:bg-white/5 hover:text-white">
                            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="currentColor"><circle cx="4.500" cy="10" r="1.600" /><circle cx="10" cy="10" r="1.600" /><circle cx="15.500" cy="10" r="1.600" /></svg>
                        </button>
                    </li>;
                })}
            </ul>
        </section>
    );
}

function Requests({ people, onToast }: { people: FriendPerson[]; onToast: ShowToast }) {
    const [open, setOpen] = useState(people.length <= 2);
    const [busy, setBusy] = useState<string | null>(null);
    // A decline first asks whether to block as well, so someone who keeps asking can be stopped.
    const [declining, setDeclining] = useState<string | null>(null);
    async function answer(person: FriendPerson, answer: "accept" | "decline" | "block") {
        setBusy(person.id);
        const ok = answer === "accept" ? await acceptFriend(person.id)
            : answer === "block" ? await blockPlayer(person.id) : await removeFriend(person.id);
        setBusy(null);
        setDeclining(null);
        if (!ok) onToast("error", t("Не успяхме да отговорим. Опитай отново."));
        else if (answer === "accept") { onToast("ok", t("{name} вече ти е приятел.", { name: person.name })); track("friend_added"); }
        else if (answer === "block") { onToast("ok", t("Играчът е блокиран. Можеш да го отблокираш от профила си.")); track("player_blocked", { game: "friends" }); }
    }
    return (
        <section className="mt-6 overflow-hidden rounded-2xl lg:mt-0 lg:rounded-2xl bg-gold-500/[0.09] ring-1 ring-gold-500/30">
            <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}
                className="flex w-full cursor-pointer items-center gap-3 p-3.5 text-left">
                <span className="flex -space-x-3">
                    {people.slice(0, 3).map(person => <span key={person.id} className="size-9 rounded-full ring-2 ring-[#1d2a22]">
                        <PlayerAvatar avatar={person.avatar ?? undefined} color={person.color ?? undefined} photo={person.photo} className="rounded-full border-0" />
                    </span>)}
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold">
                    {people.length === 1 ? t("{name} иска да сте приятели", { name: people[0].name }) : t("{length} покани за приятелство", { length: people.length })}
                </span>
                <svg viewBox="0 0 20 20" aria-hidden="true" className={`size-5 shrink-0 text-gold-500 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 8 4.5 4.5L14.5 8" /></svg>
            </button>
            {open && <ul className="border-t border-gold-500/20 px-3.5 pb-2">
                {people.map(person => <li key={person.id} className="flex items-center gap-3 py-2.5">
                    <span className="size-10 shrink-0"><PlayerAvatar avatar={person.avatar ?? undefined} color={person.color ?? undefined} photo={person.photo} className="rounded-full" /></span>
                    <span className="min-w-0 flex-1">
                        {person.playerId
                            ? <a href={playerHash(person.playerId)} className="block truncate text-sm font-medium underline-offset-4 hover:text-gold-400 hover:underline">{person.name}</a>
                            : <span className="block truncate text-sm font-medium">{person.name}</span>}
                        {person.rating != null && <RankBadge rating={person.rating} className="mt-0.5 scale-90 origin-left" />}
                    </span>
                    {declining === person.id ? <>
                        <button type="button" disabled={busy === person.id} onClick={() => void answer(person, "block")}
                            className="min-h-10 cursor-pointer rounded-xl px-3 text-sm text-red-200 transition hover:bg-red-400/10 disabled:opacity-50">{t("Блокирай")}</button>
                        <button type="button" disabled={busy === person.id} onClick={() => void answer(person, "decline")}
                            className="min-h-10 cursor-pointer rounded-xl bg-white/[0.08] px-3 text-sm font-semibold text-ink transition hover:bg-white/[0.12] disabled:opacity-50">{t("Само откажи")}</button>
                    </> : <>
                        <button type="button" disabled={busy === person.id} onClick={() => setDeclining(person.id)}
                            className="min-h-10 cursor-pointer rounded-xl px-3 text-sm text-soft transition hover:bg-white/5 disabled:opacity-50">{t("Откажи##request")}</button>
                        <button type="button" disabled={busy === person.id} onClick={() => void answer(person, "accept")}
                            className="min-h-10 cursor-pointer rounded-xl bg-gold-500 px-4 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:opacity-50">{t("Приеми")}</button>
                    </>}
                </li>)}
            </ul>}
        </section>
    );
}

function Suggestions({ people, onToast }: { people: FriendPerson[]; onToast: ShowToast }) {
    const [sent, setSent] = useState<Record<string, boolean>>({});
    async function block(person: FriendPerson) {
        if (await blockPlayer(person.id)) { onToast("ok", t("Играчът е блокиран. Можеш да го отблокираш от профила си.")); track("player_blocked", { game: "friends" }); }
        else onToast("error", t("Не успяхме да блокираме. Опитай отново."));
    }
    async function add(person: FriendPerson) {
        setSent(current => ({ ...current, [person.id]: true }));
        const result = await requestFriend({ userId: person.id });
        if (result === "accepted") { onToast("ok", t("{name} вече ти е приятел.", { name: person.name })); track("friend_added"); }
        else if (result !== "requested") {
            setSent(current => ({ ...current, [person.id]: false }));
            onToast("error", result ? requestResultText[result] : t("Няма връзка със сървъра."));
        }
    }
    return (
        <ul className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0 [scrollbar-width:none]">
            {people.map(person => <li key={person.id} className="w-[132px] shrink-0 snap-start rounded-2xl bg-white/[0.04] p-3 text-center ring-1 ring-white/[0.06]">
                <span className="mx-auto block size-14"><PlayerAvatar avatar={person.avatar ?? undefined} color={person.color ?? undefined} photo={person.photo} className="rounded-full" /></span>
                <span className="mt-2 block truncate text-sm font-medium">{person.name}</span>
                <span className="block h-5">{person.rating != null && <RankBadge rating={person.rating} className="scale-90" />}</span>
                <button type="button" disabled={sent[person.id]} onClick={() => void add(person)}
                    className="mt-2 min-h-9 w-full cursor-pointer rounded-full bg-gold-500 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:cursor-default disabled:bg-white/[0.07] disabled:text-soft">
                    {sent[person.id] ? t("Изпратено") : t("Добави")}
                </button>
                <button type="button" onClick={() => void block(person)}
                    className="mt-1 min-h-8 w-full cursor-pointer rounded-full text-xs text-muted transition hover:bg-white/5 hover:text-red-200">
                    {t("Блокирай")}
                </button>
            </li>)}
        </ul>
    );
}

function AddByCode({ onToast, onDone, ownCode, initialCode = "", inline = false }: { inline?: boolean; onToast: ShowToast; onDone: () => void; ownCode: string; initialCode?: string }) {
    const messageId = useId();
    const [code, setCode] = useState(initialCode);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const complete = code.length === friendCodeLength;

    async function submit() {
        if (!complete || busy) return;
        if (code === ownCode) { setMessage(requestResultText.self); return; }
        setBusy(true);
        const result: FriendRequestResult | null = await requestFriend({ code });
        setBusy(false);
        if (result === "requested" || result === "accepted") {
            onToast("ok", requestResultText[result]);
            track(result === "accepted" ? "friend_added" : "friend_requested");
            onDone();
        } else setMessage(result ? requestResultText[result] : t("Няма връзка със сървъра. Опитай отново."));
    }

    return (
        <form onSubmit={event => { event.preventDefault(); void submit(); }} className="mt-1">
            <label className="block">
                <span className="text-sm text-soft">{t("Код на приятеля")}</span>
                <input value={spacedCode(code)} onChange={event => { setCode(cleanFriendCode(event.target.value)); setMessage(null); }}
                    autoFocus={!initialCode && !inline} autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text"
                    placeholder="ABCD EFGH" aria-describedby={messageId}
                    className={`mt-2 w-full border border-white/10 bg-black/25 px-4 text-center font-mono font-bold tracking-[0.2em] ${inline ? "rounded-xl py-2.5 text-lg" : "rounded-2xl py-4 text-2xl"} text-ink outline-none transition placeholder:text-muted focus:border-gold-500`} />
            </label>
            <p id={messageId} role={message ? "alert" : undefined} className={`mt-2 text-sm text-red-300 empty:hidden`}>
                {message}
            </p>
            <button type="submit" disabled={!complete || busy}
                className="mt-3 min-h-12 w-full cursor-pointer rounded-xl bg-gold-500 font-semibold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40">
                {busy ? t("Изпращане…") : t("Изпрати покана")}
            </button>
        </form>
    );
}

function FriendDetails({ friend, presence, onToast, onDone, onMessage }: {
    friend: FriendPerson; presence: FriendPresence | undefined; onToast: ShowToast; onDone: () => void; onMessage: () => void;
}) {
    const [confirming, setConfirming] = useState<"remove" | "block" | null>(null);
    const playing = presence?.state === "playing" && presence.game && presence.roomCode;
    async function remove() {
        if (await removeFriend(friend.id)) { onToast("ok", t("Играчът е премахнат от приятелите.")); onDone(); }
        else onToast("error", t("Не успяхме да премахнем приятеля. Опитай отново."));
    }
    async function block() {
        if (await blockPlayer(friend.id)) {
            onToast("ok", t("Играчът е блокиран. Можеш да го отблокираш от профила си."));
            track("player_blocked", { game: "friends" });
            onDone();
        } else onToast("error", t("Не успяхме да блокираме. Опитай отново."));
    }
    return (
        <div className="text-center">
            <div className="flex justify-center">
                {presence && presence.state !== "offline"
                    ? <PresenceRing presence={presence} size="size-24"><PlayerAvatar avatar={friend.avatar ?? undefined} color={friend.color ?? undefined} photo={friend.photo} className="rounded-full border-0" /></PresenceRing>
                    : <span className="size-24"><PlayerAvatar avatar={friend.avatar ?? undefined} color={friend.color ?? undefined} photo={friend.photo} className="rounded-full" /></span>}
            </div>
            <p className={`mt-3 text-sm ${presence?.state === "playing" ? "text-gold-500" : presence?.state === "online" ? "text-emerald-300" : "text-muted"}`}>{presenceLabel(presence)}</p>
            {friend.rating != null && <p className="mt-2 flex items-center justify-center gap-2 text-sm text-soft">
                <RankBadge rating={friend.rating} /><span className="tabular-nums">{friend.rating}</span>
            </p>}
            <div className="mt-6 grid gap-2.5">
                {playing && <a href={tableHash(presence.game!, presence.roomCode!, "watch")}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gold-500 font-semibold text-felt-950 transition hover:bg-gold-400">
                    {t("Наблюдавай масата")}
                </a>}
                <button type="button" onClick={onMessage}
                    className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold transition ${playing
                        ? "border border-white/15 text-ink hover:bg-white/5" : "bg-gold-500 text-felt-950 hover:bg-gold-400"}`}>
                    {t("Напиши съобщение")}
                </button>
                {friend.playerId && <a href={playerHash(friend.playerId)}
                    className="flex min-h-12 items-center justify-center rounded-xl border border-white/15 font-semibold text-ink transition hover:bg-white/5">
                    {t("Виж профила")}
                </a>}
                {!confirming
                    ? <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setConfirming("remove")}
                            className="min-h-12 cursor-pointer rounded-xl text-sm font-medium text-soft transition hover:bg-white/5 hover:text-white">
                            {t("Премахни от приятели")}
                        </button>
                        <button type="button" onClick={() => setConfirming("block")}
                            className="min-h-12 cursor-pointer rounded-xl text-sm font-medium text-soft transition hover:bg-red-400/10 hover:text-red-200">
                            {t("Блокирай")}
                        </button>
                    </div>
                    : <div className="rounded-2xl bg-red-500/[0.08] p-3 ring-1 ring-red-400/25">
                        <p className="text-sm text-red-100">{confirming === "remove"
                            ? t("Да премахнем ли {name} от приятелите?", { name: friend.name })
                            : t("Да блокираме ли {name}? Приятелството ви ще приключи, няма да се срещате в бърза игра и няма да получаваш покани от този играч.", { name: friend.name })}</p>
                        <div className="mt-3 flex gap-2">
                            <button type="button" onClick={() => setConfirming(null)}
                                className="min-h-11 flex-1 cursor-pointer rounded-xl text-sm text-soft transition hover:bg-white/5">{t("Отказ")}</button>
                            <button type="button" onClick={() => void (confirming === "remove" ? remove() : block())}
                                className="min-h-11 flex-1 cursor-pointer rounded-xl bg-red-400/90 text-sm font-semibold text-[#2a0d0d] transition hover:bg-red-300">
                                {confirming === "remove" ? t("Премахни") : t("Блокирай")}
                            </button>
                        </div>
                    </div>}
            </div>
        </div>
    );
}

function EmptyFriends({ onShare, onAdd }: { onShare: () => void; onAdd: () => void }) {
    return (
        <section className="mt-10 text-center lg:my-10">
            <div aria-hidden="true" className="relative mx-auto h-24 w-40">
                {(["Clubs", "Hearts", "Spades"] as const).map((suit, index) => (
                    <span key={suit} className="absolute left-1/2 top-2 grid h-20 w-14 place-items-center rounded-lg bg-ink shadow-lg ring-1 ring-black/10"
                        style={{ transform: `translateX(-50%) rotate(${(index - 1) * 14}deg) translateY(${index === 1 ? -6 : 0}px)`, transformOrigin: "50% 120%" }}>
                        <SuitIcon suit={suit} colored className="size-6" />
                    </span>
                ))}
            </div>
            <h2 className={`${sectionTitle} mt-4`}>{t("Още нямаш приятели")}</h2>
            <div className="mt-5 flex justify-center gap-2.5">
                <button type="button" onClick={onShare} className={compactPrimary}>{t("Сподели кода си")}</button>
                <button type="button" onClick={onAdd} className={compactOutline}>{t("Въведи код")}</button>
            </div>
        </section>
    );
}

function Notice({ title, text }: { title: string; text?: string }) {
    return <section className="mt-12 text-center">
        <h2 className="text-base font-semibold">{title}</h2>
        {text && <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-soft">{text}</p>}
    </section>;
}
