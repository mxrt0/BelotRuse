import { useCallback, useEffect, useRef, useState } from "react";
import AvatarPicker from "./components/AvatarPicker";
import GameTable from "./components/GameTable";
import MatchViewport from "./components/MatchViewport";
import ScoreSheet from "./components/ScoreSheet";
import GameEntry from "./components/GameEntry";
import LobbyScreen from "./components/belote/LobbyScreen";
import RoomBar from "./components/belote/RoomBar";
import QuickMatchSearch from "./components/belote/QuickMatchSearch";
import SiteTopbar from "./components/ui/SiteTopbar";
import { useCreateRequest } from "./hooks/useCreateRequest";
import { usePlayerName } from "./hooks/usePlayerName";
import { loadSession } from "./services/session";
import { ConnectionNotice } from "./components/ui/Loading";
import LeaveMatchDialog from "./components/ui/LeaveMatchDialog";
import ErrorBanner from "./components/ui/ErrorBanner";
import { useAccountOnSeat } from "./hooks/useAccountOnSeat";
import { useTableLink } from "./hooks/useTableLink";
import { useBeloteRoom } from "./hooks/useBeloteRoom";
import { useAccount } from "./services/account";
import { leagueCodeOf } from "./services/leagues";
import { useSettings } from "./services/settings";
import { usePublicRooms } from "./services/usePublicRooms";
import { track } from "./services/monitoring";
import TableChat, { ChatButton } from "./components/chat/TableChat";
import { useHeldResult } from "./hooks/useHeldResult";
import { TableFrameContext } from "./hooks/useTableFrame";
import { useChatOpen, useTableChat } from "./hooks/useTableChat";
import { isMuted, useMutes } from "./services/mutes";
import { t } from "./services/i18n";

function BeloteApp() {
    const belote = useBeloteRoom();
    const { status, busy, error, setError, getConnection } = belote;
    const live = belote.roomState;
    const results = useHeldResult(live, live?.room.code ?? null, !live || live.isSpectator ? "other" : live.matchScore?.matchWinner ? "over" : live.game ? "other" : "lobby",
        state => ({ ...state, rematch: null }));
    const roomState = results.state;
    const toLobby = async () => {
        results.follow();
        if (!results.holding) await belote.returnToLobby();
    };
    const connected = status === "connected";
    const disabled = busy || !connected;

    const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const openScoreSheet = useCallback(() => setScoreSheetOpen(true), []);
    const closeScoreSheet = useCallback(() => setScoreSheetOpen(false), []);
    const closePicker = useCallback(() => setPickerOpen(false), []);

    const account = useAccount();
    // Send the chosen look whenever we are in a room: after creating, joining or rejoining, and on each change.
    const { avatar, color } = useSettings();
    const roomCode = roomState?.room.code;
    const { setAppearance } = belote;
    useEffect(() => {
        if (!roomCode || !connected || !avatar || !color) return;
        const timer = window.setTimeout(() => void setAppearance(avatar, color), 300);
        return () => window.clearTimeout(timer);
    }, [roomCode, connected, avatar, color, setAppearance]);

    const room = roomState?.room;
    const publicRooms = usePublicRooms(getConnection, !room && connected);
    const spectating = !!roomState?.isSpectator;
    const me = spectating ? undefined : room?.players.find(player => player.seat === roomState?.yourSeat);
    const game = roomState?.game;
    const isHost = me?.isHost ?? false;
    const entry = !room && !belote.queue;
    const [createRequest, requestCreate] = useCreateRequest(!entry);
    const { name, ready: nameReady, signedIn, withName, askName, nameDialog } = usePlayerName({
        lobby: entry && connected && !busy && !createRequest && !loadSession(), error, clearError: () => setError(null)
    });

    const chatOpen = useChatOpen();
    const chat = useTableChat({ getConnection, connected, room: room?.code ?? null, open: chatOpen.open,
        seats: room?.players.map(player => ({ seat: player.seat, name: player.displayName, isBot: !!player.isBot })) ?? [] });
    useMutes();
    const hiddenInChat = useCallback((seat: string, sender: string) => isMuted("belote", roomCode, seat, sender), [roomCode]);
    const chatButton = <ChatButton open={chatOpen.open} unread={chat.unread} onToggle={chatOpen.toggle} />;

    // Count each finished match once, from the seat of a player who played it.
    const finished = !spectating && room && roomState?.matchScore?.matchWinner ? `${room.code}:${roomState.dealHistory?.length ?? 0}` : "";
    const counted = useRef("");
    useEffect(() => {
        if (!finished || counted.current === finished) return;
        counted.current = finished;
        track("match_finished", { game: "belote", bots: !!room?.players.some(player => player.isBot), quick: !!room?.isQuick });
        if (room?.cupId) track(leagueCodeOf(room.cupId) ? "league_game" : "cup_game", { game: "belote" });
    }, [finished, room]);
    const { invitedCode } = useTableLink({
        game: "belote", ready: connected && nameReady && !busy, room: roomCode ?? null, spectating, searching: !!belote.queue,
        withName,
        follow: (link, name) => void (link.mode === "watch" ? belote.spectate(link.code)
            : link.mode === "join" ? belote.joinRoom(link.code, name)
                : link.mode === "bots" ? belote.playWithBots(name)
                : belote.findMatch(name, link.mode === "cup", link.mode === "league" ? link.code : null)),
        leave: belote.leaveRoom, cancelSearch: belote.cancelMatch, refuse: setError
    });
    useAccountOnSeat(getConnection, !!me);

    return (
        <main className={`${game ? "fixed inset-x-0 top-0 h-dvh overflow-clip" : "min-h-screen"} ${room && chatOpen.open ? "xl:pr-80" : ""} bg-felt-950 text-ink selection:bg-amber-400/30`}>
            <div className="pointer-events-none fixed inset-x-0 top-0 h-112.5 bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_70%)]" />
            {room && <h1 className="sr-only">{t("Белот, маса {code}", { code: room.code })}</h1>}
            {/* In a lobby or a search only the wordmark shows, so a stray tap can't leave the table. */}
            {!game && <SiteTopbar active="belote" locked={!!room || !!belote.queue}
                create={entry ? { game: "belote", onCreate: requestCreate } : undefined} />}

            <div className={`relative mx-auto ${game ? "flex h-full flex-col px-2 sm:px-4" : entry ? "max-w-7xl px-4 sm:px-7 lg:max-w-[120rem] lg:px-0" : "max-w-7xl px-4 sm:px-7 lg:max-w-page lg:px-8"}`}>

                <div className={entry ? "lg:px-6" : "contents"}>
                    <ErrorBanner message={error} onClose={() => setError(null)} />
                    {!game && <ConnectionNotice connected={connected} className="mt-3" />}
                </div>

                {!room && belote.queue ? (
                    <QuickMatchSearch queue={belote.queue} busy={busy} onCancel={() => void belote.cancelMatch()} />
                ) : !room ? (
                    <GameEntry game="belote" name={name} signedIn={signedIn} onAskName={askName} invitedCode={invitedCode}
                        createRequest={createRequest} onRequestCreate={requestCreate}
                        publicRooms={publicRooms} disabled={disabled || !nameReady} busy={busy}
                        onQuickMatch={() => withName(name => void belote.findMatch(name))}
                        onCreate={listing => withName(name => void belote.createRoom(name, listing))}
                        onJoin={code => withName(name => void belote.joinRoom(code, name))}
                        onWatch={code => void belote.spectate(code)} />
                ) : (
                    <section className={game ? "flex min-h-0 flex-1 flex-col py-2" : "py-10 sm:py-14"}>
                        <RoomBar room={room} inGame={!!game} spectating={spectating} isHost={isHost} disabled={disabled}
                            onError={setError} onOpenScoreSheet={openScoreSheet} chatButton={chatButton}
                            onToggleListing={() => void belote.lobbyAction("SetListing", !room.isPublic, room.roomName)}
                            onLeave={() => roomState?.leavingIsALoss ? setLeaving(true) : void belote.leaveRoom()} />
                        {leaving && roomState?.leavingIsALoss && <LeaveMatchDialog disabled={disabled} onClose={() => setLeaving(false)} onLeave={() => void belote.leaveRoom()}>
                            {t("Бот ще заеме мястото ти, а играта ще се брои за загуба, каквото и да стане после.")}
                        </LeaveMatchDialog>}

                        {game ? <TableFrameContext value={{ chatButton, chatOpen: chatOpen.open, error, onLeave: () => void belote.leaveRoom(), onStartWithout: belote.startWithout }}>
                            <MatchViewport results={game.phase === "Scoring" && belote.resultsVisible}>
                                <GameTable
                                    state={roomState!}
                                    callouts={belote.callouts}
                                    busy={disabled}
                                    onBid={belote.submitBid}
                                    onPlayCard={belote.playCard}
                                    onReturnToLobby={toLobby}
                                    onRematch={belote.rematch}
                                    onQuickAgain={cup => belote.playQuickAgain(name || me?.displayName || "", cup ? room.cupId ?? null : null)}
                                    onDropRemaining={belote.dropRemaining}
                                    onCutDeck={belote.cutDeck}
                                    onReaction={belote.sendReaction}
                                    reactionsDisabled={!connected}
                                    onResultsVisible={belote.setResultsVisible}
                                    onOpenScoreSheet={openScoreSheet}
                                    onBlock={belote.block} onReport={belote.report}
                                    signedIn={account.status === "signedIn"}
                                />
                            </MatchViewport>
                            {scoreSheetOpen && <ScoreSheet state={roomState!} onClose={closeScoreSheet} loadLastDeal={belote.loadLastDeal}
                                hideLatest={game.phase === "Scoring" && (!belote.resultsVisible || !!roomState!.dropReveal)} />}
                        </TableFrameContext> : (
                            <LobbyScreen room={room} yourSeat={roomState!.yourSeat} spectating={spectating} isHost={isHost}
                                disabled={disabled} canStart={room.canStart && isHost && !disabled}
                                onAction={belote.lobbyAction}
                                onStart={() => void belote.startGame()}
                                onEditAppearance={() => setPickerOpen(true)} />
                        )}
                    </section>
                )}
            </div>
            {room && <TableChat open={chatOpen.open} onClose={chatOpen.close} messages={chat.messages} notices={chat.notices}
                mySeat={spectating ? null : roomState!.yourSeat} canWrite={!spectating} hidden={hiddenInChat} onSend={chat.send} />}
            {nameDialog}
            {pickerOpen && <AvatarPicker name={name || me?.displayName || ""} current={me} onClose={closePicker} />}
        </main>
    );
}

export default BeloteApp;
