import { useEffect, useRef } from "react";
import type { PokerSnapshot } from "./types/poker";
import PokerTable from "./components/poker/PokerTable";
import GameEntry from "./components/GameEntry";
import PokerLobby from "./components/poker/PokerLobby";
import SettingsMenu from "./components/SettingsMenu";
import SiteTopbar from "./components/ui/SiteTopbar";
import { useCreateRequest } from "./hooks/useCreateRequest";
import { usePlayerName } from "./hooks/usePlayerName";
import RoomCodeCard from "./components/ui/RoomCodeCard";
import { ConnectionNotice } from "./components/ui/Loading";
import SpectatorChip from "./components/ui/SpectatorChip";
import WatcherCount from "./components/ui/WatcherCount";
import { useAccountOnSeat } from "./hooks/useAccountOnSeat";
import { useTableLink } from "./hooks/useTableLink";
import { usePokerRoom } from "./hooks/usePokerRoom";
import { useCopyFeedback } from "./hooks/useCopyFeedback";
import { usePublicRooms } from "./services/usePublicRooms";
import { playPokerSounds, pokerSoundEvents } from "./services/pokerSounds";
import { startTitleAlert, unlockAudio } from "./services/sound";
import { track } from "./services/monitoring";
import TableChat, { ChatButton } from "./components/chat/TableChat";
import { useHeldResult } from "./hooks/useHeldResult";
import { TableFrameContext } from "./hooks/useTableFrame";
import { useChatOpen, useTableChat } from "./hooks/useTableChat";
import { t } from "./services/i18n";

export default function PokerApp() {
    const poker = usePokerRoom();
    const { state: live, connected, restoring, busy, error, setError, send } = poker;
    const results = useHeldResult(live, live?.code ?? null, !live || live.isSpectator ? "other" : live.phase === "Complete" ? "over" : live.phase === "Lobby" ? "lobby" : "other",
        state => ({ ...state, rematch: null }));
    const { state } = results;
    const toLobby = async () => {
        results.follow();
        if (!results.holding) await send("ReturnToLobby");
    };
    const [createRequest, requestCreate] = useCreateRequest(!!state);
    const { name, ready: nameReady, signedIn, withName, askName, nameDialog } = usePlayerName({
        lobby: !state && !restoring && connected && !busy && !createRequest, error, clearError: () => setError(null)
    });
    const copy = useCopyFeedback();
    const chatOpen = useChatOpen();
    const chat = useTableChat({ getConnection: poker.getConnection, connected, room: state?.code ?? null, open: chatOpen.open,
        seats: state?.players.map(player => ({ seat: String(player.seat), name: player.name, isBot: player.isBot })) ?? [] });
    const { invitedCode } = useTableLink({
        game: "poker", ready: connected && nameReady && !restoring && !busy, room: state?.code ?? null, spectating: !!state?.isSpectator, searching: false,
        withName,
        // Poker has no quick match, so its links only join or watch.
        follow: (link, name) => {
            if (link.mode === "watch") void poker.watch(link.code);
            else if (link.mode === "join") void poker.enter("JoinRoom", name, link.code);
        },
        leave: poker.leave, refuse: setError
    });
    useAccountOnSeat(poker.getConnection, !!state && !state.isSpectator);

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
    const entry = !state && !savedPending;
    async function copyCode() {
        try { await navigator.clipboard.writeText(state!.code); copy.mark(state!.code); }
        catch { setError(t("Кодът не беше копиран. Копирай го ръчно.")); }
    }

    return (
        <main className={`min-h-dvh bg-felt-950 pb-5 text-ink ${state && state.phase !== "Lobby" ? "lg:bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,#17392c,#0b1413)] lg:pb-2" : ""} ${state && chatOpen.open ? "xl:pr-80" : ""}`}>
            {state && <h1 className="sr-only">{t("Покер, маса {code}", { code: state.code })}</h1>}
            {/* At the table the room bar is enough on desktop, as in Belote: the height goes to the felt. */}
            <div className={state && state.phase !== "Lobby" ? "lg:hidden" : "contents"}><SiteTopbar active="poker" locked={!!state || savedPending}
                create={entry ? { game: "poker", onCreate: requestCreate } : undefined} /></div>
            <div className={`mx-auto max-w-6xl px-3 sm:px-7 ${entry ? "lg:max-w-[120rem] lg:px-0" : "lg:max-w-page lg:px-8"}`}>
                <div className={entry ? "lg:px-6" : "contents"}>
                {error && <div role="alert" className="my-3 flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                    {error}<button type="button" aria-label={t("Затвори")} onClick={() => setError(null)} className="cursor-pointer px-2 text-xl">×</button>
                </div>}
                <ConnectionNotice connected={connected} className="mt-3" />
                </div>
                {!state ? savedPending ? <p className="py-10 text-center text-sm text-soft">{t("Връщаме те на масата…")}</p> : (
                    <GameEntry game="poker" name={name} signedIn={signedIn} onAskName={askName} invitedCode={invitedCode}
                        createRequest={createRequest} onRequestCreate={requestCreate} publicRooms={publicRooms} disabled={disabled || !nameReady} busy={busy}
                        onCreate={listing => withName(name => void poker.enter("CreateRoom", name, "", listing))}
                        onJoin={code => withName(name => void poker.enter("JoinRoom", name, code))}
                        onWatch={code => void poker.watch(code)} />
                ) : <>
                    <nav aria-label={t("Покер маса")} className="flex h-12 items-center justify-between">
                        <div className="flex items-center gap-2">
                            {(state.phase !== "Lobby" || state.isSpectator) && <button type="button" onClick={() => void copyCode()} aria-label={t("Копирай кода {code}", { code: state.code })} className="min-h-9 cursor-pointer font-mono text-sm tracking-widest text-soft">{state.code}</button>}
                            {copy.copied && <span key={copy.count} role="status" className="copy-feedback text-xs text-gold-500">{t("Копирано ✓")}</span>}
                            {state.isSpectator && <SpectatorChip />}
                            <WatcherCount count={state.spectatorCount ?? 0} />
                            {host && state.phase !== "Lobby" && <button type="button" disabled={disabled}
                                onClick={() => void send("SetListing", !state.isPublic, state.roomName)}
                                aria-label={state.isPublic ? t("Публична маса. Направи я частна") : t("Частна маса. Направи я публична")}
                                title={state.isPublic ? t("Публична: вижда се в списъка") : t("Частна: само с код")}
                                className="grid size-9 cursor-pointer place-items-center rounded-lg text-sm hover:bg-white/5 disabled:opacity-40">
                                {state.isPublic ? "🌐" : "🔒"}
                            </button>}
                        </div>
                        <div className="flex items-center gap-1">
                            <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} className="size-11" />
                            <SettingsMenu game="poker" />
                            <button type="button" disabled={disabled} aria-label={state.isSpectator ? t("Спри наблюдаването") : t("Напусни масата")}
                                title={state.isSpectator ? t("Спри наблюдаването") : t("Напусни масата")}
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
                        : <TableFrameContext value={{ chatButton: <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} className="size-11" />, chatOpen: chatOpen.open, error, onLeave: () => void poker.leave(), onStartWithout: () => send("StartWithout") }}><PokerTable state={state} disabled={disabled}
                            onAct={(action, amount = 0) => send("Act", action, amount)}
                            onReturn={toLobby}
                            onRematch={() => send("Rematch")} /></TableFrameContext>}
                </>}
            </div>
            {nameDialog}
            {state && <TableChat open={chatOpen.open} onClose={chatOpen.close} messages={chat.messages} notices={chat.notices}
                mySeat={state.isSpectator ? null : String(state.yourSeat)} canWrite={!state.isSpectator} onSend={chat.send} />}
        </main>
    );
}
