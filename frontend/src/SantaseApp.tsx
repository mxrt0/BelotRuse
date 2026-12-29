import { useCallback, useEffect, useRef, useState } from "react";
import type { VisibleCallout } from "./types/game";
import type { SantaseReaction, SantaseSnapshot } from "./types/santase";
import { useAccount } from "./services/account";
import GameEntry from "./components/GameEntry";
import QuickMatchSearch from "./components/belote/QuickMatchSearch";
import SantaseLobby from "./components/santase/SantaseLobby";
import SantaseTable from "./components/santase/SantaseTable";
import SettingsMenu from "./components/SettingsMenu";
import SiteTopbar from "./components/ui/SiteTopbar";
import { useCreateRequest } from "./hooks/useCreateRequest";
import { usePlayerName } from "./hooks/usePlayerName";
import RoomCodeCard from "./components/ui/RoomCodeCard";
import { ConnectionNotice } from "./components/ui/Loading";
import LeaveMatchDialog from "./components/ui/LeaveMatchDialog";
import SpectatorChip from "./components/ui/SpectatorChip";
import WatcherCount from "./components/ui/WatcherCount";
import { useAccountOnSeat } from "./hooks/useAccountOnSeat";
import { useTableLink } from "./hooks/useTableLink";
import { useSantaseRoom } from "./hooks/useSantaseRoom";
import { useCopyFeedback } from "./hooks/useCopyFeedback";
import { usePublicRooms } from "./services/usePublicRooms";
import { playCardSound, playCollectSound, playTurnChime, playWinSound, startTitleAlert, unlockAudio } from "./services/sound";
import { track } from "./services/monitoring";
import { leagueCodeOf } from "./services/leagues";
import { callText } from "./services/santase";
import { quickChats } from "./services/callouts";
import { isMuted, useMutes } from "./services/mutes";
import TableChat, { ChatButton } from "./components/chat/TableChat";
import { useHeldResult } from "./hooks/useHeldResult";
import { TableFrameContext } from "./hooks/useTableFrame";
import { useChatOpen, useTableChat } from "./hooks/useTableChat";
import { t } from "./services/i18n";

const bubbleMs = 2600;

export default function SantaseApp() {
    // Speech bubbles: table calls from the snapshot and reactions from the hub, each shown for a few seconds.
    const [bubbles, setBubbles] = useState<VisibleCallout[]>([]);
    const say = useCallback((bubble: VisibleCallout) => {
        setBubbles(current => [...current.filter(item => item.seat !== bubble.seat || item.kind !== bubble.kind), bubble]);
        window.setTimeout(() => setBubbles(current => current.filter(item => item.id !== bubble.id)), bubbleMs);
    }, []);
    // The latest snapshot, for checking a reaction against the mutes when it arrives.
    const table = useRef<SantaseSnapshot | null>(null);
    const onReaction = useCallback((reaction: SantaseReaction) => {
        const sender = table.current?.players.find(player => player.seat === reaction.seat);
        if (isMuted("santase", table.current?.code, String(reaction.seat), sender?.name)) return;
        const chat = quickChats.find(item => item.id === reaction.reaction);
        say({ id: `reaction-${performance.now()}`, roomCode: "", seat: String(reaction.seat), kind: "Reaction", reaction: reaction.reaction, text: chat?.text ?? reaction.reaction });
    }, [say]);

    const santase = useSantaseRoom(onReaction);
    const { state: live, receivedAt, queue, connected, restoring, busy, error, setError, send } = santase;
    const results = useHeldResult(live, live?.code ?? null, !live || live.isSpectator ? "other" : live.phase === "Complete" ? "over" : live.phase === "Lobby" ? "lobby" : "other",
        state => ({ ...state, rematch: null }));
    const { state } = results;
    const toLobby = async () => {
        results.follow();
        if (!results.holding) await send("ReturnToLobby");
    };
    useEffect(() => { table.current = state; }, [state]);
    const account = useAccount();
    const [createRequest, requestCreate] = useCreateRequest(!!state || !!queue);
    const { name, ready: nameReady, signedIn, withName, askName, nameDialog } = usePlayerName({
        lobby: !state && !queue && !restoring && connected && !busy && !createRequest, error, clearError: () => setError(null)
    });
    const copy = useCopyFeedback();
    const { invitedCode } = useTableLink({
        game: "santase", ready: connected && nameReady && !restoring && !busy, room: state?.code ?? null, spectating: !!state?.isSpectator, searching: !!queue,
        withName,
        follow: (link, name) => void (link.mode === "watch" ? santase.watch(link.code)
            : link.mode === "join" ? santase.enter("JoinRoom", name, link.code)
                : santase.findMatch(name, link.mode === "cup", link.mode === "league" ? link.code : null)),
        leave: santase.leave, cancelSearch: santase.cancelMatch, refuse: setError
    });
    useAccountOnSeat(santase.getConnection, !!state && !state.isSpectator);

    const chatOpen = useChatOpen();
    const chat = useTableChat({ getConnection: santase.getConnection, connected, room: state?.code ?? null, open: chatOpen.open,
        seats: state?.players.map(player => ({ seat: String(player.seat), name: player.name, isBot: player.isBot })) ?? [] });
    useMutes();
    const chatCode = state?.code;
    const hiddenInChat = useCallback((seat: string, sender: string) => isMuted("santase", chatCode, seat, sender), [chatCode]);
    // Table calls (20/40, closing, the nine, 66) arrive as the snapshot's LastCall.
    const lastCall = state?.lastCall;
    const heardCall = useRef<number | null>(null);
    useEffect(() => {
        if (!lastCall || heardCall.current === lastCall.id) return;
        const first = heardCall.current === null;
        heardCall.current = lastCall.id;
        // Don't replay an old call when a saved room is restored.
        if (first && state?.phase !== "Playing") return;
        say({ id: `call-${lastCall.id}`, roomCode: "", seat: String(lastCall.seat), kind: "Call", text: callText(lastCall) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lastCall?.id, say]);

    // Card sounds come from comparing each snapshot with the one before it.
    const heard = useRef<SantaseSnapshot | null>(null);
    useEffect(() => {
        const before = heard.current;
        heard.current = state;
        if (!state || !before || before.code !== state.code) return;
        const was = before.deal, now = state.deal;
        if (now && was && now.dealer === was.dealer && before.history.length === state.history.length) {
            if (now.trickCount > was.trickCount) { playCardSound(); window.setTimeout(playCollectSound, 1150); }
            else if (now.ledCard && !was.ledCard) playCardSound();
        }
        if (state.phase === "Complete" && before.phase !== "Complete" && state.winner === state.yourSeat) window.setTimeout(playWinSound, state.leftName ? 0 : 1600);
    }, [state]);

    const finished = state?.phase === "Complete" && !state.isSpectator ? `${state.code}:${state.history.length}` : "";
    useEffect(() => {
        if (finished) track("match_finished", { game: "santase", bots: !!state?.players.some(player => player.isBot) });
        if (finished && state?.cupId) track(leagueCodeOf(state.cupId) ? "league_game" : "cup_game", { game: "santase" });
        // Once per finished match; the player list is read at that moment.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [finished]);
    const yourTurn = !!state?.deal?.legal && state.phase === "Playing";
    useEffect(() => {
        if (!yourTurn) return;
        playTurnChime();
        return startTitleAlert();
    }, [yourTurn]);
    useEffect(() => {
        document.addEventListener("pointerdown", unlockAudio);
        document.addEventListener("keydown", unlockAudio);
        return () => {
            document.removeEventListener("pointerdown", unlockAudio);
            document.removeEventListener("keydown", unlockAudio);
        };
    }, []);

    const publicRooms = usePublicRooms(santase.getConnection, !state && !queue && !restoring && connected);
    const you = state?.players.find(player => player.seat === state.yourSeat);
    const host = !!you?.isHost;
    const disabled = busy || !connected;
    const [leaving, setLeaving] = useState(false);
    const savedPending = restoring && !state;
    const entry = !state && !savedPending && !queue;
    async function copyCode() {
        try { await navigator.clipboard.writeText(state!.code); copy.mark(state!.code); }
        catch { setError(t("Кодът не беше копиран. Копирай го ръчно.")); }
    }

    return (
        <main className={`min-h-dvh bg-felt-950 pb-5 text-ink ${state && state.phase !== "Lobby" ? "lg:bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,#17392c,#0b1413)] lg:pb-2" : ""} ${state && chatOpen.open ? "xl:pr-80" : ""}`}>
            {state && <h1 className="sr-only">{t("Сантасе, маса {code}", { code: state.code })}</h1>}
            {/* At the table the room bar is enough on desktop, as in Belote: the height goes to the felt. */}
            <div className={state && state.phase !== "Lobby" ? "lg:hidden" : "contents"}><SiteTopbar active="santase" locked={!!state || savedPending || !!queue}
                create={entry ? { game: "santase", onCreate: requestCreate } : undefined} /></div>
            <div className={`mx-auto max-w-6xl px-3 sm:px-7 ${entry ? "lg:max-w-[120rem] lg:px-0" : "lg:max-w-page lg:px-8"}`}>
                <div className={entry ? "lg:px-6" : "contents"}>
                {error && <div role="alert" className="my-3 flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                    {error}<button type="button" aria-label={t("Затвори")} onClick={() => setError(null)} className="cursor-pointer px-2 text-xl">×</button>
                </div>}
                <ConnectionNotice connected={connected} className="mt-3" />
                </div>
                {!state ? savedPending ? <p className="py-10 text-center text-sm text-soft">{t("Връщаме те на масата…")}</p>
                    : queue ? <QuickMatchSearch queue={queue} busy={busy} seats={2} onCancel={() => void santase.cancelMatch()} />
                        : <GameEntry game="santase" name={name} signedIn={signedIn} onAskName={askName} invitedCode={invitedCode}
                            createRequest={createRequest} onRequestCreate={requestCreate}
                            publicRooms={publicRooms} disabled={disabled || !nameReady} busy={busy}
                            onQuickMatch={() => withName(name => void santase.findMatch(name))}
                            onCreate={listing => withName(name => void santase.enter("CreateRoom", name, "", listing))}
                            onJoin={code => withName(name => void santase.enter("JoinRoom", name, code))}
                            onWatch={code => void santase.watch(code)} />
                    : <>
                        <nav aria-label={t("Маса за сантасе")} className="flex h-12 items-center justify-between">
                            <div className="flex items-center gap-2">
                                {(state.phase !== "Lobby" || state.isSpectator) && <button type="button" onClick={() => void copyCode()} aria-label={t("Копирай кода {code}", { code: state.code })} className="min-h-9 cursor-pointer font-mono text-sm tracking-widest text-soft">{state.code}</button>}
                                {copy.copied && <span key={copy.count} role="status" className="copy-feedback text-xs text-gold-500">{t("Копирано ✓")}</span>}
                                {state.isSpectator && <SpectatorChip />}
                                <WatcherCount count={state.spectatorCount} />
                            </div>
                            <div className="flex items-center gap-1">
                                <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} className="size-11" />
                                <SettingsMenu game="santase" />
                                <button type="button" disabled={disabled} aria-label={state.isSpectator ? t("Спри наблюдаването") : t("Напусни масата")}
                                    title={state.isSpectator ? t("Спри наблюдаването") : state.phase === "Playing" || state.phase === "DealOver" ? t("Напусни играта") : t("Напусни масата")}
                                    onClick={() => state.leavingIsALoss ? setLeaving(true) : void santase.leave()} className="grid size-11 cursor-pointer place-items-center rounded-lg text-red-300 hover:bg-red-950/50 disabled:opacity-40">
                                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg>
                                </button>
                            </div>
                        </nav>
                        {state.phase === "Lobby"
                            ? <>
                                {!state.isSpectator && <RoomCodeCard code={state.code} game="santase" width="max-w-lg" />}
                                <SantaseLobby state={state} host={host} disabled={disabled} send={send} />
                            </>
                            : <TableFrameContext value={{ chatButton: <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} className="size-11" />, chatOpen: chatOpen.open, error, onLeave: () => void santase.leave(), onStartWithout: async () => { /* Two players: nobody to go on without. */ } }}><SantaseTable state={state} receivedAt={receivedAt} disabled={!connected} bubbles={bubbles}
                                onAct={santase.act}
                                onNext={() => send("NextDeal")}
                                onReturn={toLobby}
                                onRematch={() => send("Rematch")}
                                onQuickAgain={cup => santase.nextQuickMatch(you?.name ?? name, cup ? state.cupId ?? null : null)}
                                onReaction={santase.sendReaction}
                                onBlock={santase.block} onReport={santase.report} signedIn={account.status === "signedIn"} /></TableFrameContext>}
                    </>}
            </div>
            {nameDialog}
            {leaving && state?.leavingIsALoss && <LeaveMatchDialog disabled={disabled} onClose={() => setLeaving(false)} onLeave={() => void santase.leave()}>
                {t("Мачът свършва веднага и е загуба за теб. {value} печели.", { value: state.players.find(player => player.seat !== state.yourSeat)?.name ?? t("Противникът") })}
            </LeaveMatchDialog>}
            {state && <TableChat open={chatOpen.open} onClose={chatOpen.close} messages={chat.messages} notices={chat.notices}
                mySeat={state.isSpectator ? null : String(state.yourSeat)} canWrite={!state.isSpectator} hidden={hiddenInChat} onSend={chat.send} />}
        </main>
    );
}
