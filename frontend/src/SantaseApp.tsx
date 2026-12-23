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
import RoomCodeCard from "./components/ui/RoomCodeCard";
import { ConnectionNotice } from "./components/ui/Loading";
import SpectatorChip from "./components/ui/SpectatorChip";
import WatcherCount from "./components/ui/WatcherCount";
import { useSantaseRoom } from "./hooks/useSantaseRoom";
import { useCopyFeedback } from "./hooks/useCopyFeedback";
import { usePublicRooms } from "./services/usePublicRooms";
import { playCardSound, playCollectSound, playTurnChime, playWinSound, startTitleAlert, unlockAudio } from "./services/sound";
import { track } from "./services/monitoring";
import { inviteCode, wantsAutoJoin, wantsCupMatch, wantsQuickMatch, watchCode } from "./services/invite";
import { leagueCodeOf, leagueMatchFromHash } from "./services/leagues";
import { loadSantaseSession } from "./services/santaseSession";
import { callText } from "./services/santase";
import { quickChats } from "./services/callouts";
import { isMuted, useMutes } from "./services/mutes";
import TableChat, { ChatButton } from "./components/chat/TableChat";
import { useChatOpen, useTableChat } from "./hooks/useTableChat";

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
    const { state, receivedAt, queue, connected, restoring, busy, error, setError, send } = santase;
    useEffect(() => { table.current = state; }, [state]);
    const [name, setName] = useState("");
    const account = useAccount();
    // Signed-in players start with their saved name; whatever they type afterwards wins.
    const [accountName, setAccountName] = useState("");
    if (account.displayName !== accountName) {
        setAccountName(account.displayName);
        if (account.displayName && !name.trim()) setName(account.displayName);
    }
    const copy = useCopyFeedback();
    const [invitedCode] = useState(() => inviteCode(window.location.hash));
    const [createRequest, requestCreate] = useCreateRequest();
    // A friend's invite ("&join"), "Гледай" ("?watch=") or the home page's "?quick" acts once, unless a saved room is being restored.
    const tablePending = useRef(loadSantaseSession() ? null : watchCode(window.location.hash)
        ? { mode: "watch" as const, code: watchCode(window.location.hash)! }
        : wantsAutoJoin(window.location.hash) && invitedCode ? { mode: "join" as const, code: invitedCode }
            : leagueMatchFromHash(window.location.hash) ? { mode: "league" as const, code: leagueMatchFromHash(window.location.hash)! }
            : wantsCupMatch(window.location.hash) ? { mode: "cup" as const, code: "" }
                : wantsQuickMatch(window.location.hash) ? { mode: "quick" as const, code: "" } : null);
    const { enter, watch, findMatch } = santase;

    const chatOpen = useChatOpen();
    const chat = useTableChat({ getConnection: santase.getConnection, connected, room: state?.code ?? null, open: chatOpen.open,
        seats: state?.players.map(player => ({ seat: String(player.seat), name: player.name, isBot: player.isBot })) ?? [] });
    useMutes();
    const chatCode = state?.code;
    const hiddenInChat = useCallback((seat: string, sender: string) => isMuted("santase", chatCode, seat, sender), [chatCode]);
    useEffect(() => {
        const pending = tablePending.current;
        if (!pending || !connected || state || restoring) return;
        if (pending.mode !== "watch" && !name.trim()) return;
        tablePending.current = null;
        void (pending.mode === "watch" ? watch(pending.code)
            : pending.mode === "league" ? findMatch(name.trim(), false, pending.code)
            : pending.mode === "quick" || pending.mode === "cup" ? findMatch(name.trim(), pending.mode === "cup")
                : enter("JoinRoom", name.trim(), pending.code));
    }, [connected, name, state, restoring, enter, watch, findMatch]);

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
            if (now.trickCount > was.trickCount) { playCardSound(); window.setTimeout(playCollectSound, 450); }
            else if (now.ledCard && !was.ledCard) playCardSound();
        }
        if (state.phase === "Complete" && before.phase !== "Complete" && state.winner === state.yourSeat) playWinSound();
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
    const savedPending = restoring && !state;
    async function copyCode() {
        try { await navigator.clipboard.writeText(state!.code); copy.mark(state!.code); }
        catch { setError("Кодът не беше копиран. Копирай го ръчно."); }
    }

    return (
        <main lang="bg" className={`min-h-dvh bg-felt-950 pb-5 text-ink ${state && state.phase !== "Lobby" ? "lg:bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,#17392c,#0b1413)] lg:pb-2" : ""} ${state && chatOpen.open ? "xl:pr-80" : ""}`}>
            {state && <h1 className="sr-only">Сантасе, маса {state.code}</h1>}
            {/* At the table the room bar is enough on desktop, as in Belote: the height goes to the felt. */}
            <div className={state && state.phase !== "Lobby" ? "lg:hidden" : "contents"}><SiteTopbar active="santase" locked={!!state || savedPending || !!queue}
                create={!state && !savedPending && !queue ? { game: "santase", onCreate: requestCreate } : undefined} /></div>
            <div className="mx-auto max-w-6xl px-3 sm:px-7 lg:max-w-page lg:px-8">
                {error && <div role="alert" className="my-3 flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                    {error}<button type="button" aria-label="Затвори" onClick={() => setError(null)} className="cursor-pointer px-2 text-xl">×</button>
                </div>}
                <ConnectionNotice connected={connected} className="mt-3" />
                {!state ? savedPending ? <p className="py-10 text-center text-sm text-soft">Възстановяване на стаята…</p>
                    : queue ? <QuickMatchSearch queue={queue} busy={busy} seats={2} onCancel={() => void santase.cancelMatch()} />
                        : <GameEntry game="santase" title="Сантасе" rulesHref="#/santase/rules" name={name} onName={setName} invitedCode={invitedCode} createRequest={createRequest}
                            publicRooms={publicRooms} disabled={disabled} busy={busy}
                            onQuickMatch={() => void findMatch(name.trim())}
                            onCreate={listing => void enter("CreateRoom", name.trim(), "", listing)}
                            onJoin={code => void enter("JoinRoom", name.trim(), code)}
                            onWatch={code => void watch(code)} />
                    : <>
                        <nav aria-label="Стая за сантасе" className="flex h-12 items-center justify-between">
                            <div className="flex items-center gap-2">
                                {(state.phase !== "Lobby" || state.isSpectator) && <button type="button" onClick={() => void copyCode()} aria-label={`Копирай кода ${state.code}`} className="min-h-9 cursor-pointer font-mono text-sm tracking-widest text-soft">{state.code}</button>}
                                {copy.copied && <span key={copy.count} role="status" className="copy-feedback text-xs text-gold-500">Копирано ✓</span>}
                                {state.isSpectator && <SpectatorChip />}
                                <WatcherCount count={state.spectatorCount} />
                            </div>
                            <div className="flex items-center gap-1">
                                <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} className="size-11" />
                                <SettingsMenu game="santase" />
                                <button type="button" disabled={disabled} aria-label={state.isSpectator ? "Спри да гледаш" : "Напусни стаята"}
                                    title={state.isSpectator ? "Спри да гледаш" : state.phase === "Playing" || state.phase === "DealOver" ? "Напусни: бот ще довърши играта вместо теб" : "Напусни стаята"}
                                    onClick={() => void santase.leave()} className="grid size-11 cursor-pointer place-items-center rounded-lg text-red-300 hover:bg-red-950/50 disabled:opacity-40">
                                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg>
                                </button>
                            </div>
                        </nav>
                        {state.phase === "Lobby"
                            ? <>
                                {!state.isSpectator && <RoomCodeCard code={state.code} game="santase" width="max-w-lg" />}
                                <SantaseLobby state={state} host={host} disabled={disabled} send={send} />
                            </>
                            : <SantaseTable state={state} receivedAt={receivedAt} disabled={!connected} bubbles={bubbles}
                                onAct={santase.act}
                                onNext={() => send("NextDeal")}
                                onReturn={() => send("ReturnToLobby")}
                                onQuickAgain={() => santase.nextQuickMatch(you?.name ?? name.trim(), state.cupId ?? null)}
                                onReaction={santase.sendReaction}
                                onBlock={santase.block} onReport={santase.report} signedIn={account.status === "signedIn"} />}
                    </>}
            </div>
            {state && <TableChat open={chatOpen.open} onClose={chatOpen.close} messages={chat.messages} notices={chat.notices}
                mySeat={state.isSpectator ? null : String(state.yourSeat)} canWrite={!state.isSpectator} hidden={hiddenInChat} onSend={chat.send} />}
        </main>
    );
}
