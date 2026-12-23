import { useCallback, useEffect, useRef, useState } from "react";
import AvatarPicker from "./components/AvatarPicker";
import GameTable from "./components/GameTable";
import MatchViewport from "./components/MatchViewport";
import ScoreSheet from "./components/ScoreSheet";
import EntryScreen from "./components/belote/EntryScreen";
import LobbyScreen from "./components/belote/LobbyScreen";
import RoomBar from "./components/belote/RoomBar";
import QuickMatchSearch from "./components/belote/QuickMatchSearch";
import SiteTopbar from "./components/ui/SiteTopbar";
import { useCreateRequest } from "./hooks/useCreateRequest";
import { ConnectionNotice } from "./components/ui/Loading";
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
import { useChatOpen, useTableChat } from "./hooks/useTableChat";
import { isMuted, useMutes } from "./services/mutes";

function BeloteApp() {
    const belote = useBeloteRoom();
    const { status, roomState, busy, error, setError, getConnection } = belote;
    const connected = status === "connected";
    const disabled = busy || !connected;

    const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const openScoreSheet = useCallback(() => setScoreSheetOpen(true), []);
    const closeScoreSheet = useCallback(() => setScoreSheetOpen(false), []);
    const closePicker = useCallback(() => setPickerOpen(false), []);

    const [displayName, setDisplayName] = useState("");
    const account = useAccount();
    // Signed-in players start with their saved name; whatever they type afterwards wins.
    const [accountName, setAccountName] = useState("");
    if (account.displayName !== accountName) {
        setAccountName(account.displayName);
        if (account.displayName && !displayName.trim()) setDisplayName(account.displayName);
    }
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
    const name = displayName.trim();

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
        game: "belote", ready: connected && !busy, room: roomCode ?? null, spectating, searching: !!belote.queue,
        savedName: !!name && name === account.displayName,
        follow: link => void (link.mode === "watch" ? belote.spectate(link.code)
            : link.mode === "join" ? belote.joinRoom(link.code, name)
                : belote.findMatch(name, link.mode === "cup", link.mode === "league" ? link.code : null)),
        leave: belote.leaveRoom, cancelSearch: belote.cancelMatch, refuse: setError
    });
    const [createRequest, requestCreate] = useCreateRequest(!!room || !!belote.queue);
    useAccountOnSeat(getConnection, !!me);

    return (
        <main className={`${game ? "fixed inset-x-0 top-0 h-dvh overflow-clip" : "min-h-screen"} ${room && chatOpen.open ? "xl:pr-80" : ""} bg-felt-950 text-ink selection:bg-amber-400/30`}>
            <div className="pointer-events-none fixed inset-x-0 top-0 h-112.5 bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_70%)]" />
            {room && <h1 className="sr-only">Белот, маса {room.code}</h1>}
            {/* In a lobby or a search only the wordmark shows, so a stray tap can't leave the table. */}
            {!game && <SiteTopbar active="belote" locked={!!room || !!belote.queue}
                create={!room && !belote.queue ? { game: "belote", onCreate: requestCreate } : undefined} />}

            <div className={`relative mx-auto ${game ? "flex h-full flex-col px-2 sm:px-4" : "max-w-7xl px-4 sm:px-7 lg:max-w-page lg:px-8"}`}>

                <ErrorBanner message={error} onClose={() => setError(null)} />
                {!game && <ConnectionNotice connected={connected} className="mt-3" />}

                {!room && belote.queue ? (
                    <QuickMatchSearch queue={belote.queue} busy={busy} onCancel={() => void belote.cancelMatch()} />
                ) : !room ? (
                    <EntryScreen name={displayName} onName={setDisplayName} invitedCode={invitedCode} createRequest={createRequest}
                        publicRooms={publicRooms} disabled={disabled} busy={busy}
                        onQuickMatch={() => void belote.findMatch(name)}
                        onCreate={listing => void belote.createRoom(name, listing)}
                        onJoin={code => void belote.joinRoom(code, name)}
                        onWatch={code => void belote.spectate(code)} />
                ) : (
                    <section className={game ? "flex min-h-0 flex-1 flex-col py-2" : "py-10 sm:py-14"}>
                        <RoomBar room={room} inGame={!!game} spectating={spectating} isHost={isHost} disabled={disabled}
                            onError={setError} onOpenScoreSheet={openScoreSheet} chatButton={chatButton}
                            onToggleListing={() => void belote.lobbyAction("SetListing", !room.isPublic, room.roomName)}
                            onLeave={() => void belote.leaveRoom()} />

                        {game ? <>
                            <MatchViewport results={game.phase === "Scoring" && belote.resultsVisible}>
                                <GameTable
                                    state={roomState!}
                                    callouts={belote.callouts}
                                    busy={disabled}
                                    onBid={belote.submitBid}
                                    onPlayCard={belote.playCard}
                                    onReturnToLobby={room.isQuick ? () => belote.playQuickAgain(name || me?.displayName || "", room.cupId ?? null) : belote.returnToLobby}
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
                        </> : (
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
            {pickerOpen && <AvatarPicker name={name || me?.displayName || ""} current={me} onClose={closePicker} />}
        </main>
    );
}

export default BeloteApp;
