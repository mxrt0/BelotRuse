import { useEffect, useRef, useState } from "react";
import type { PokerSnapshot } from "./types/poker";
import { useAccount } from "./services/account";
import PokerTable from "./components/poker/PokerTable";
import PokerEntry from "./components/poker/PokerEntry";
import PokerLobby from "./components/poker/PokerLobby";
import SettingsMenu from "./components/SettingsMenu";
import SiteTopbar from "./components/ui/SiteTopbar";
import { useCreateRequest } from "./hooks/useCreateRequest";
import RoomCodeCard from "./components/ui/RoomCodeCard";
import { ConnectionNotice } from "./components/ui/Loading";
import SpectatorChip from "./components/ui/SpectatorChip";
import WatcherCount from "./components/ui/WatcherCount";
import { usePokerRoom } from "./hooks/usePokerRoom";
import { useCopyFeedback } from "./hooks/useCopyFeedback";
import { usePublicRooms } from "./services/usePublicRooms";
import { playPokerSounds, pokerSoundEvents } from "./services/pokerSounds";
import { startTitleAlert, unlockAudio } from "./services/sound";
import { track } from "./services/monitoring";
import { inviteCode, wantsAutoJoin, watchCode } from "./services/invite";
import { loadPokerSession } from "./services/pokerSession";
import TableChat, { ChatButton } from "./components/chat/TableChat";
import { useChatOpen, useTableChat } from "./hooks/useTableChat";

export default function PokerApp() {
    const poker = usePokerRoom();
    const { state, connected, restoring, busy, error, setError, send } = poker;
    const [name, setName] = useState("");
    const account = useAccount();
    // Signed-in players start with their saved name; whatever they type afterwards wins.
    const [accountName, setAccountName] = useState("");
    if (account.displayName !== accountName) {
        setAccountName(account.displayName);
        if (account.displayName && !name.trim()) setName(account.displayName);
    }
    const copy = useCopyFeedback();
    const chatOpen = useChatOpen();
    const chat = useTableChat({ getConnection: poker.getConnection, connected, room: state?.code ?? null, open: chatOpen.open,
        seats: state?.players.map(player => ({ seat: String(player.seat), name: player.name, isBot: player.isBot })) ?? [] });
    const [invitedCode] = useState(() => inviteCode(window.location.hash));
    const [createRequest, requestCreate] = useCreateRequest();
    // A friend's invite ("&join") or "Гледай" ("?watch=") acts once, unless a saved room is being restored.
    const tablePending = useRef(loadPokerSession() ? null : watchCode(window.location.hash)
        ? { mode: "watch" as const, code: watchCode(window.location.hash)! }
        : wantsAutoJoin(window.location.hash) && invitedCode ? { mode: "join" as const, code: invitedCode } : null);
    const { enter, watch } = poker;
    useEffect(() => {
        const pending = tablePending.current;
        if (!pending || !connected || state || restoring) return;
        if (pending.mode === "join" && !name.trim()) return;
        tablePending.current = null;
        void (pending.mode === "watch" ? watch(pending.code) : enter("JoinRoom", name.trim(), pending.code));
    }, [connected, name, state, restoring, enter, watch]);

    // Table sounds come from comparing each snapshot with the one before it.
    const heard = useRef<PokerSnapshot | null>(null);
    useEffect(() => {
        if (!state) { heard.current = null; return; }
        playPokerSounds(pokerSoundEvents(heard.current, state));
        heard.current = state;
    }, [state]);
    const finished = state?.phase === "Complete" && !state.isSpectator ? state.code : "";
    useEffect(() => {
        if (finished) track("match_finished", { game: "poker", bots: !!state?.players.some(player => player.isBot) });
        // Once per finished tournament; the player list is read at that moment.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [finished]);
    const yourTurn = !!state && state.actorSeat === state.yourSeat && state.phase !== "Results" && state.phase !== "Complete" && state.phase !== "Lobby";
    useEffect(() => yourTurn ? startTitleAlert() : undefined, [yourTurn]);
    useEffect(() => {
        document.addEventListener("pointerdown", unlockAudio);
        document.addEventListener("keydown", unlockAudio);
        return () => {
            document.removeEventListener("pointerdown", unlockAudio);
            document.removeEventListener("keydown", unlockAudio);
        };
    }, []);

    const publicRooms = usePublicRooms(poker.getConnection, !state && !restoring && connected);
    const you = state?.players.find(player => player.seat === state.yourSeat);
    const host = !!you?.isHost;
    const disabled = busy || !connected;
    const savedPending = restoring && !state;
    async function copyCode() {
        try { await navigator.clipboard.writeText(state!.code); copy.mark(state!.code); }
        catch { setError("Кодът не беше копиран. Копирай го ръчно."); }
    }

    return (
        <main lang="bg" className={`min-h-dvh bg-felt-950 pb-5 text-ink ${state && state.phase !== "Lobby" ? "lg:bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,#17392c,#0b1413)] lg:pb-2" : ""} ${state && chatOpen.open ? "xl:pr-80" : ""}`}>
            {state && <h1 className="sr-only">Покер, маса {state.code}</h1>}
            {/* At the table the room bar is enough on desktop, as in Belote: the height goes to the felt. */}
            <div className={state && state.phase !== "Lobby" ? "lg:hidden" : "contents"}><SiteTopbar active="poker" locked={!!state || savedPending}
                create={!state && !savedPending ? { game: "poker", onCreate: requestCreate } : undefined} /></div>
            <div className="mx-auto max-w-6xl px-3 sm:px-7 lg:max-w-page lg:px-8">
                {error && <div role="alert" className="my-3 flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                    {error}<button type="button" aria-label="Затвори" onClick={() => setError(null)} className="cursor-pointer px-2 text-xl">×</button>
                </div>}
                <ConnectionNotice connected={connected} className="mt-3" />
                {!state ? savedPending ? <p className="py-10 text-center text-sm text-soft">Възстановяване на стаята…</p> : (
                    <PokerEntry name={name} onName={setName} invitedCode={invitedCode} createRequest={createRequest} publicRooms={publicRooms} disabled={disabled} busy={busy}
                        onCreate={listing => void poker.enter("CreateRoom", name.trim(), "", listing)}
                        onJoin={code => void poker.enter("JoinRoom", name.trim(), code)}
                        onWatch={code => void poker.watch(code)} />
                ) : <>
                    <nav aria-label="Покер стая" className="flex h-12 items-center justify-between">
                        <div className="flex items-center gap-2">
                            {(state.phase !== "Lobby" || state.isSpectator) && <button type="button" onClick={() => void copyCode()} aria-label={`Копирай кода ${state.code}`} className="min-h-9 cursor-pointer font-mono text-sm tracking-widest text-soft">{state.code}</button>}
                            {copy.copied && <span key={copy.count} role="status" className="copy-feedback text-xs text-gold-500">Копирано ✓</span>}
                            {state.isSpectator && <SpectatorChip />}
                            <WatcherCount count={state.spectatorCount ?? 0} />
                            {host && state.phase !== "Lobby" && <button type="button" disabled={disabled}
                                onClick={() => void send("SetListing", !state.isPublic, state.roomName)}
                                aria-label={state.isPublic ? "Публична стая. Направи я частна" : "Частна стая. Направи я публична"}
                                title={state.isPublic ? "Публична: вижда се в списъка" : "Частна: само с код"}
                                className="grid size-9 cursor-pointer place-items-center rounded-lg text-sm hover:bg-white/5 disabled:opacity-40">
                                {state.isPublic ? "🌐" : "🔒"}
                            </button>}
                        </div>
                        <div className="flex items-center gap-1">
                            <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} className="size-11" />
                            <SettingsMenu game="poker" />
                            <button type="button" disabled={disabled} aria-label={state.isSpectator ? "Спри да гледаш" : "Напусни стаята"}
                                title={state.isSpectator ? "Спри да гледаш" : "Напусни стаята"}
                                onClick={() => void poker.leave()} className="grid size-11 cursor-pointer place-items-center rounded-lg text-red-300 hover:bg-red-950/50 disabled:opacity-40">
                                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg>
                            </button>
                        </div>
                    </nav>
                    {state.phase === "Lobby"
                        ? <>
                            {!state.isSpectator && <RoomCodeCard code={state.code} game="poker" width="max-w-lg" />}
                            <PokerLobby state={state} host={host} disabled={disabled} send={send} />
                        </>
                        : <PokerTable state={state} disabled={disabled}
                            onAct={(action, amount = 0) => send("Act", action, amount)}
                            onReturn={() => send("ReturnToLobby")} />}
                </>}
            </div>
            {state && <TableChat open={chatOpen.open} onClose={chatOpen.close} messages={chat.messages} notices={chat.notices}
                mySeat={state.isSpectator ? null : String(state.yourSeat)} canWrite={!state.isSpectator} onSend={chat.send} />}
        </main>
    );
}
