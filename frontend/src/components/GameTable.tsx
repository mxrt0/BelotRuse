
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import type {
    CardDto,
    RoomSyncSnapshot,
    TrickSnapshot
} from "../types/game";

import PlayingCard from "./PlayingCard";
import { useTurnFocus } from "../hooks/useTurnFocus";
import { beloteSpeech } from "../services/tableSpeech";
import CardBack from "./CardBack";
import BiddingPanel from "./BiddingPanel";

import type { AvailableAnnouncement } from "../types/game";
import type { VisibleCallout } from "../types/game";
import AnnouncementPanel from "./AnnouncementPanel";
import { useStandingBefore } from "../hooks/useStanding";
import DealConclusion from "./DealConclusion";
import PlayedCard from "./table/PlayedCard";
import MatchScorePanel from "./MatchScorePanel";
import PlayerSpeechBubble from "./PlayerSpeechBubble";
import TableReactionMenu from "./TableReactionMenu";
import type { TableReaction } from "../services/callouts";
import ActionTimer from "./ActionTimer";
import { calloutText } from "../services/callouts";
import CutDeckPanel from "./CutDeckPanel";
import OpponentHand from "./OpponentHand";
import DealAnimation from "./DealAnimation";
import TrickCollection from "./TrickCollection";
import PlayerAvatar from "./PlayerAvatar";
import RankBadge from "./ui/RankBadge";
import PlayerMenu, { MutedIcon } from "./ui/PlayerMenu";
import type { ReportReason } from "../services/reports";
import { isMuted, useMutes } from "../services/mutes";
import { playCardSound, startTitleAlert, vibrate } from "../services/sound";
import { updateSettings, useSettings } from "../services/settings";
import { handLayout } from "../services/handLayout";
import { CUT_DURATION, DEAL_REVEAL_LEAD, FLIGHT_DURATION, planDeal } from "../services/dealing";
import type { CutOrigin, DealBatch } from "../services/dealing";
import TableFelt from "./table/TableFelt";
import { locale, t } from "../services/i18n";

type BidAction = "Pass" | "Bid" | "Contra" | "Recontra";

interface GameTableProps {
    state: RoomSyncSnapshot;
    callouts?: VisibleCallout[];
    busy: boolean;
    onBid: (action: BidAction, contract?: string) => Promise<void>;
    onPlayCard: (card: CardDto, belote: boolean, announcements?: AvailableAnnouncement[]) => Promise<boolean>;
    onReturnToLobby: () => Promise<void>;
    onRematch: () => Promise<void>;
    onQuickAgain: (cup: boolean) => Promise<void>;
    onDropRemaining: () => Promise<void>;
    onCutDeck: (position: number) => Promise<boolean>;
    onReaction: (reaction: TableReaction) => Promise<void>;
    reactionsDisabled: boolean;
    onResultsVisible: (visible: boolean) => void;
    onOpenScoreSheet: () => void;
    /** Blocks the signed-in player at a seat; offered in the seat menu only when you are signed in. */
    onBlock?: (seat: string) => Promise<boolean | void>;
    onReport?: (seat: string, reason: ReportReason) => Promise<boolean | void>;
    signedIn?: boolean;
}

const seats = ["North", "West", "South", "East"];
const suitOrder = ["Clubs", "Diamonds", "Spades", "Hearts"];
const rankOrder = ["Seven", "Eight", "Nine", "Jack", "Queen", "King", "Ten", "Ace"];

function keyOf(card: CardDto): string {
    return `${card.suit}:${card.rank}`;
}

function positionsFor(yourSeat: string) {
    const i = seats.indexOf(yourSeat);

    return {
        bottom: yourSeat,
        left: seats[(i + 3) % 4],
        top: seats[(i + 2) % 4],
        right: seats[(i + 1) % 4]
    };
}

function Player({
    seat,
    state,
    callout,
    hand,
    showDeck = false,
    deckRevealDelay = 0,
    bubblePosition = "above",
    onOpenMenu,
    canBlock = false
}: {
    seat: string;
    state: RoomSyncSnapshot;
    callout: VisibleCallout[];
    hand?: ReactNode;
    showDeck?: boolean;
    deckRevealDelay?: number;
    bubblePosition?: "above" | "below" | "left" | "right";
    /** Set for other people at the table: their name opens the mute and block menu. */
    onOpenMenu?: () => void;
    canBlock?: boolean;
}) {
    useMutes();
    const person = state.room.players.find(p => p.seat === seat);
    const muted = !!onOpenMenu && isMuted("belote", state.room.code, seat, person?.displayName);
    const lastAction = state.game?.phase === "Bidding" ? state.bidding?.lastActions?.[seat] : undefined;
    const lastBid = lastAction && calloutText({ roomCode: state.room.code, seat, ...lastAction });
    const dealer = state.game?.dealerSeat === seat;
    const positions = positionsFor(state.yourSeat);
    const deckAngle = seat === positions.top ? 180
        : seat === positions.left ? 90
        : seat === positions.right ? -90 : 0;
    const deckDistance = seat === positions.bottom ? 170 : seat === positions.top ? 140 : 126;

    const active =
        state.game?.currentPlayerSeat === seat &&
        (state.game.phase === "Playing" ||
         state.game.phase === "Bidding" || state.game.phase === "Cutting");
    const autoPlayingLastCard = state.game?.phase === "Playing" &&
        state.game.players.some(player => player.seat === seat && player.cardCount === 1);

    return (
        <div className={[
            "relative isolate flex w-[60px] flex-col items-center px-1 py-1 text-center sm:w-24 sm:px-2 sm:py-2",
            callout.length ? "z-50" : ""
        ].join(" ")}>
            <div data-player-seat={seat} data-deal-origin={dealer && !showDeck ? "" : undefined} className="relative mb-1 size-11 sm:size-[72px]">
                {hand}
                {lastBid && <span className="pointer-events-none absolute -top-2 left-1/2 z-10 max-w-[76px] -translate-x-1/2 -translate-y-full truncate rounded bg-gold-500 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-3 text-felt-950 shadow-sm sm:max-w-32 sm:text-xs sm:leading-4"
                    title={lastBid.toLocaleUpperCase(locale)}>{lastBid}</span>}
                <PlayerAvatar avatar={person?.avatar} color={person?.color} photo={person?.photo} active={active} premium={!!person?.isPremium} />
                {person?.rating != null && <RankBadge rating={person.rating} variant="pip" className="pointer-events-auto absolute -left-2 -top-1 z-10" />}
                {dealer && <span role="img" aria-label={t("Раздаващ")} title={t("Раздаващ")}
                    className="pointer-events-none absolute -bottom-1 -right-2 z-10 grid size-5 place-items-center rounded-full border border-[#fff0bc] bg-[#edae2d] text-xs font-bold leading-none text-felt-950 shadow-sm sm:size-6 sm:text-sm">D</span>}
                {dealer && showDeck && <div
                    className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 [transform:var(--mobile-deck-transform)] sm:[transform:var(--desktop-deck-transform)]"
                    style={{
                        "--mobile-deck-transform": `rotate(${deckAngle}deg) translateY(-${deckDistance}px)`,
                        "--desktop-deck-transform": `rotate(${deckAngle}deg) translateY(-230px)`
                    } as CSSProperties}>
                    <div data-deal-origin role="img" aria-label={t("Тесте пред раздаващия")}
                        className={`absolute h-[78px] w-[52px] -translate-x-1/2 -translate-y-1/2 sm:h-[122px] sm:w-[83px] ${deckRevealDelay ? "dealt-card-reveal" : ""}`}
                        style={deckRevealDelay ? { animationDelay: `${deckRevealDelay}ms` } : undefined}>
                        {[-6, -3, 0].map((angle, i) => <span key={angle} className="absolute inset-0"
                            style={{ transform: `translate(${i * 2}px, ${-i * 2}px) rotate(${angle}deg)` }}>
                            <CardBack />
                        </span>)}
                    </div>
                </div>}
                {callout.length > 0 && <PlayerSpeechBubble callouts={callout} position={bubblePosition} name={person?.displayName ?? seat} />}
            </div>
            {onOpenMenu
                ? <button type="button" onClick={onOpenMenu} aria-haspopup="dialog"
                    aria-label={`${person?.displayName ?? seat}: ${canBlock ? t("виж профила, скрий реакциите или блокирай") : t("скрий реакциите")}`}
                    className="pointer-events-auto relative flex max-w-full cursor-pointer items-center gap-0.5 rounded before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] bg-[var(--felt-label)] px-1 text-[11px] font-semibold text-white transition hover:bg-black/50 sm:px-1.5 sm:text-sm">
                    <span className="truncate">{person?.displayName ?? seat}</span>
                    {muted && <MutedIcon />}
                </button>
                : <span className="relative max-w-full truncate rounded bg-[var(--felt-label)] px-1 text-[11px] font-semibold text-white sm:px-1.5 sm:text-sm">
                    {person?.displayName ?? seat}
                </span>}
            <div className="relative h-3 w-full [&>div]:absolute [&>div]:bottom-0 [&>div]:left-0 [&>div]:mt-0">
                {active && !autoPlayingLastCard && state.game && <ActionTimer key={state.game.actionDeadlineUtc} game={state.game} />}
            </div>
        </div>
    );
}

function CenterTrick({
    trick,
    positions,
    animate
}: {
    trick: TrickSnapshot | null;
    positions: ReturnType<typeof positionsFor>;
    animate: boolean;
}) {
    return (
        <div className="relative isolate h-36 w-36 sm:h-44 sm:w-44">
            {trick?.plays.map(({ seat, card }, index) => {
                const x = seat === positions.left ? -20 : seat === positions.right ? 20 : 0;
                const y = seat === positions.top ? -27 : seat === positions.bottom ? 27 : 0;
                return (
                    <div key={keyOf(card)} className="absolute -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, zIndex: index }}>
                        <PlayedCard card={card} animate={animate} x={x * 4} y={y * 4} small />
                    </div>
                );
            })}
        </div>
    );
}

function shownTrickPlays(plays: TrickSnapshot["plays"] | undefined, pendingCard: CardDto | null, seat: string) {
    return [...(plays ?? []), ...(pendingCard ? [{ seat, card: pendingCard }] : [])];
}

export default function GameTable({
    state,
    callouts = [],
    busy,
    onBid,
    onPlayCard,
    onReturnToLobby,
    onRematch,
    onQuickAgain,
    onDropRemaining,
    onCutDeck,
    onReaction,
    reactionsDisabled,
    onResultsVisible,
    onOpenScoreSheet,
    onBlock,
    onReport,
    signedIn = false
}: GameTableProps) {
    useStandingBefore(state.room.cupId, !state.isSpectator && !state.matchScore?.matchWinner);
    const [menuSeat, setMenuSeat] = useState<string | null>(null);
    // Other people (not bots) get a menu on their name; spectators have none.
    const menuFor = (seat: string) => {
        const person = state.room.players.find(player => player.seat === seat);
        return !state.isSpectator && person && !person.isBot && seat !== state.yourSeat ? () => setMenuSeat(seat) : undefined;
    };
    const menuPerson = menuSeat ? state.room.players.find(player => player.seat === menuSeat) : undefined;
    const game = state.game!;
    const bid = state.bidding;
    const legal = state.legalActions;
    const tableRef = useRef<HTMLElement>(null);
    const [selectedCut, setSelectedCut] = useState(16);
    const [cutLayout, setCutLayout] = useState<Omit<CutOrigin, "angle" | "position"> | null>(null);
    const recordCutLayout = useCallback((layout: Omit<CutOrigin, "angle" | "position">) => {
        setCutLayout(previous => previous && Object.keys(layout).every(key => previous[key as keyof typeof layout] === layout[key as keyof typeof layout]) ? previous : layout);
    }, []);
    const [initialVersion] = useState(state.version);
    const counts = Object.fromEntries(game.players.map(player => [player.seat, player.cardCount]));
    const countSignature = seats.map(seat => counts[seat] ?? 0).join(",");
    const [previousDeal, setPreviousDeal] = useState(() => ({ phase: game.phase, counts, signature: countSignature, actionStarts: game.actionStartsUtc, id: 0 }));
    const [dealBatch, setDealBatch] = useState<DealBatch | null>(null);
    const [panelPause, setPanelPause] = useState<{ id: number; duration: number } | null>(() => {
        const duration = Date.parse(game.actionStartsUtc ?? "") - Date.parse(game.serverTimeUtc);
        return duration > 0 ? { id: 0, duration } : null;
    });

    const newBidTurn = game.phase === "Bidding" && previousDeal.actionStarts !== game.actionStartsUtc;
    if (previousDeal.signature !== countSignature || previousDeal.phase !== game.phase || newBidTurn) {
        const isDeal = (previousDeal.phase === "Cutting" && (game.phase === "Bidding" || game.phase === "Playing")) ||
            (previousDeal.phase === "Bidding" && game.phase === "Playing");
        let flights = isDeal ? planDeal(previousDeal.counts, game.players, game.dealerSeat) : [];
        const positions = positionsFor(state.yourSeat);
        const cutFrom = previousDeal.phase === "Cutting" && isDeal && cutLayout &&
            !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? {
                ...cutLayout,
                position: selectedCut,
                angle: game.dealerSeat === positions.top ? 180 : game.dealerSeat === positions.left ? 90 : game.dealerSeat === positions.right ? -90 : 0
            } : undefined;
        if (cutFrom) flights = flights.map(flight => ({ ...flight, delay: flight.delay + CUT_DURATION }));
        if (game.phase === "Cutting") { setSelectedCut(16); setCutLayout(null); }
        if (previousDeal.phase !== game.phase || newBidTurn) {
            const allPassed = previousDeal.phase === "Bidding" && game.phase === "Cutting";
            const openingBids = previousDeal.phase === "Cutting" && game.phase === "Bidding";
            const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            const dealDuration = reducedMotion || !flights.length ? 0 : flights.at(-1)!.delay + FLIGHT_DURATION + 60;
            const serverPause = Math.max(0, Date.parse(game.actionStartsUtc ?? "") - Date.parse(game.serverTimeUtc));
            const duration = Number.isFinite(serverPause) ? serverPause
                : allPassed ? 1500 : openingBids ? dealDuration + 1200 : 0;
            setPanelPause(duration > 0 ? { id: previousDeal.id + 1, duration } : null);
        }
        setPreviousDeal({ phase: game.phase, counts, signature: countSignature, actionStarts: game.actionStartsUtc, id: previousDeal.id + 1 });
        setDealBatch(flights.length ? { id: previousDeal.id + 1, flights, cutFrom } : null);
    }

    useEffect(() => {
        if (!panelPause) return;
        const timer = window.setTimeout(() => setPanelPause(null), panelPause.duration);
        return () => window.clearTimeout(timer);
    }, [panelPause]);

    useEffect(() => {
        if (!dealBatch) return;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const duration = reducedMotion ? 0 : dealBatch.flights.at(-1)!.delay + FLIGHT_DURATION + 60;
        const timer = window.setTimeout(() => setDealBatch(null), duration);
        return () => window.clearTimeout(timer);
    }, [dealBatch]);

    const positions = positionsFor(state.yourSeat);
    const speech = (seat: string) => callouts.filter(call =>
        call.roomCode === state.room.code && call.seat === seat && (call.version ?? 0) <= state.version);

    const { ascending } = useSettings();
    const [declarationCard, setDeclarationCard] = useState<CardDto | null>(null);
    const [declarationAccepted, setDeclarationAccepted] = useState(false);
    const [collectingTrick, setCollectingTrick] = useState<{ id: number; trick: TrickSnapshot; final: boolean } | null>(null);
    const finishCollection = useCallback(() => setCollectingTrick(null), []);

    const playing = game.phase === "Playing";
    const bidding = game.phase === "Bidding";
    const scoring = game.phase === "Scoring";
    const cutting = game.phase === "Cutting";

    const spectating = !!state.isSpectator;
    const yourTurn = !spectating && game.currentPlayerSeat === state.yourSeat;
    const canChooseCard = playing && yourTurn && game.yourHand.length > 1;
    const playableKeys = new Set(
        legal?.playableCards.map(keyOf) ?? []
    );

    const canAct = canChooseCard && !busy && !dealBatch && !panelPause && !collectingTrick;
    const canDeclareBelote = (card: CardDto) => (legal?.beloteCards ?? []).some(candidate => keyOf(candidate) === keyOf(card));
    const pendingCard = declarationCard && canChooseCard && playableKeys.has(keyOf(declarationCard)) ? declarationCard : null;
    if (declarationCard && !pendingCard) setDeclarationCard(null);
    const sortedHand = game.yourHand.map((card, handIndex) => ({ card, handIndex }))
        .filter(({ card }) => !pendingCard || keyOf(card) !== keyOf(pendingCard))
        .sort((a, b) => suitOrder.indexOf(a.card.suit) - suitOrder.indexOf(b.card.suit) ||
            (ascending ? 1 : -1) * (rankOrder.indexOf(a.card.rank) - rankOrder.indexOf(b.card.rank)));
    const announcements = legal?.availableAnnouncements ?? [];
    const automaticPass = bidding && bid?.highestBid === "AllTrump" &&
        legal?.availableBidActions.length === 1 && legal.availableBidActions[0] === "Pass";

    const completedCount = state.completedTricks.length;
    const [previousCompletedCount, setPreviousCompletedCount] =
        useState(completedCount);
    const [previousPhase, setPreviousPhase] = useState(game.phase);
    if (game.phase !== previousPhase) {
        setPreviousPhase(game.phase);
        if (cutting || bidding) {
            setCollectingTrick(null);
        }
    }

    // Adjust local state when a new server snapshot changes the trick count.
    // Initial snapshots establish the count without replaying old tricks.
    if (completedCount !== previousCompletedCount) {
        setPreviousCompletedCount(completedCount);
        const trick = state.completedTricks.at(-1);
        setCollectingTrick(completedCount > previousCompletedCount && trick?.winnerSeat && !state.dropReveal
            ? { id: completedCount, trick, final: scoring } : null);
    }

    // One card sound per card that lands on the table; bulk changes (rejoin, revealed drop) stay silent.
    const playedCount = new Set([
        ...state.completedTricks.flatMap(trick => trick.plays),
        ...(shownTrickPlays(state.currentTrick?.plays, pendingCard, state.yourSeat))
    ].map(play => keyOf(play.card))).size;
    const playedCountRef = useRef<number | null>(null);
    useEffect(() => {
        const previous = playedCountRef.current;
        playedCountRef.current = playedCount;
        if (previous !== null && playedCount > previous && playedCount - previous <= 2) playCardSound();
    }, [playedCount]);

    // Nudge the player when a decision is theirs: vibrate, and flash the tab title while it is hidden.
    const yourDecision = yourTurn && !state.dropReveal &&
        (cutting || (bidding && !automaticPass) || canChooseCard);
    useEffect(() => {
        if (!yourDecision) return;
        vibrate(120);
        return startTitleAlert();
    }, [yourDecision]);

    useTurnFocus(tableRef, yourDecision && !busy && !dealBatch && !panelPause && !collectingTrick && !pendingCard);

    const [nextDealSeconds, setNextDealSeconds] = useState(5);
    const nextDealAt = game.nextDealAtUtc;
    const serverTime = game.serverTimeUtc;

    useEffect(() => {
        if (!nextDealAt) return;

        // Start the countdown at the scoring snapshot, including time spent
        // collecting the final trick or showing revealed hands.
        const duration = Date.parse(nextDealAt) - Date.parse(serverTime);
        const started = performance.now();
        const timer = window.setInterval(() => {
            const remaining = Math.max(0, duration - (performance.now() - started));
            setNextDealSeconds(Math.ceil(remaining / 1000));
            if (remaining === 0) window.clearInterval(timer);
        }, 100);
        return () => window.clearInterval(timer);
    }, [nextDealAt, serverTime]);

    const showResults = scoring && !collectingTrick;
    const revealEndsAt = state.dropReveal?.endsAtUtc;
    const revealRemaining = revealEndsAt ? Math.max(0, Date.parse(revealEndsAt) - Date.parse(serverTime)) : 0;
    const [finishedReveal, setFinishedReveal] = useState<string | null>(null);
    const showReveal = !!revealEndsAt && revealRemaining > 0 && finishedReveal !== revealEndsAt;

    useEffect(() => {
        if (!showReveal || !revealEndsAt) return;
        const timer = window.setTimeout(() => setFinishedReveal(revealEndsAt), revealRemaining);
        return () => window.clearTimeout(timer);
    }, [showReveal, revealEndsAt, revealRemaining]);

    useEffect(() => onResultsVisible(showResults), [showResults, onResultsVisible]);

    async function play(card: CardDto) {
        if (!canAct || pendingCard || !playableKeys.has(keyOf(card))) return;
        if (announcements.length > 0 || canDeclareBelote(card)) {
            setDeclarationAccepted(false);
            setDeclarationCard(card);
        }
        else await onPlayCard(card, false);
    }

    const shownTrick = pendingCard ? {
        winnerSeat: null,
        plays: [...(state.currentTrick?.plays ?? []), { seat: state.yourSeat, card: pendingCard }]
    } : state.currentTrick;
    const showDropButton = canChooseCard && !!legal?.canDropRemaining;

    return (
        <section ref={tableRef} data-belote-table aria-label={t("Маса за белот")} className="relative isolate flex min-h-[var(--table-min-height,0px)] flex-col rounded-2xl border border-[var(--felt-border)] bg-[var(--felt-base)] shadow-2xl sm:rounded-2xl">
            {dealBatch && <DealAnimation key={dealBatch.id} batch={dealBatch} table={tableRef} />}
            {menuSeat && menuPerson && <PlayerMenu game="belote" code={state.room.code} seat={menuSeat} name={menuPerson.displayName} playerId={menuPerson.playerId}
                signedIn={signedIn && !!onBlock} onBlock={() => onBlock!(menuSeat)} onReport={onReport && (reason => onReport(menuSeat, reason))} onClose={() => setMenuSeat(null)} />}
            {/* One menu for the whole deal: it stays open and usable through bids, declarations and phase changes. */}
            {!scoring && !spectating && <TableReactionMenu
                disabled={reactionsDisabled} cutting={cutting} promptOpen={!!pendingCard && !declarationAccepted}
                clearingDropButton={showDropButton} onSend={onReaction}
                premium={!!state.room.players.find(player => player.seat === state.yourSeat)?.isPremium} />}
            <p role="status" className="sr-only">{showResults || dealBatch ? "" : beloteSpeech(state)}</p>
            <TableFelt />
            <div className="sticky top-2 z-30 h-0">
                <div className="absolute left-2 top-2 w-24 sm:left-4 sm:top-4 sm:w-44">
                    <MatchScorePanel state={state} beforeDealResult={scoring && (!showResults || showReveal)} />
                    <button type="button" onClick={onOpenScoreSheet} aria-label={t("Отвори тефтера")} title={t("Тефтер")}
                        className="absolute inset-0 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500" />
                </div>
            </div>

            {showResults ? (
                <DealConclusion key={state.dropReveal?.endsAtUtc ?? "results"} state={state} busy={busy} onReturnToLobby={onReturnToLobby} onRematch={onRematch} onQuickAgain={onQuickAgain}
                    nextDealSeconds={nextDealAt ? nextDealSeconds : null} positions={positions}
                    revealDuration={showReveal ? revealRemaining : 0} fresh={state.version > initialVersion} />
            ) : (
                <div className="relative flex flex-1 flex-col sm:contents">
                    <div className="flex justify-center pb-5 pt-6 sm:pb-2">
                        <Player seat={positions.top} state={state} callout={speech(positions.top)} onOpenMenu={menuFor(positions.top)} canBlock={signedIn && !!onBlock} bubblePosition="right" showDeck={bidding || !!dealBatch} deckRevealDelay={dealBatch?.cutFrom ? CUT_DURATION : 0}
                            hand={<OpponentHand seat={positions.top} count={counts[positions.top] ?? 0} position="top" batch={dealBatch} />} />
                    </div>
                    <div className={`flex flex-1 flex-col items-center justify-center px-2 ${cutting ? "min-h-[354px] sm:min-h-[420px]" : "min-h-[264px] sm:min-h-[288px]"}`}>
                        <div className="pointer-events-none absolute inset-x-1 top-[calc(50%+8px)] flex -translate-y-1/2 items-start justify-between sm:inset-x-6 sm:top-1/2">
                            <Player seat={positions.left} state={state} callout={speech(positions.left)} onOpenMenu={menuFor(positions.left)} canBlock={signedIn && !!onBlock} bubblePosition="right" showDeck={bidding || !!dealBatch} deckRevealDelay={dealBatch?.cutFrom ? CUT_DURATION : 0}
                                hand={<OpponentHand seat={positions.left} count={counts[positions.left] ?? 0} position="left" batch={dealBatch} />} />
                            <Player seat={positions.right} state={state} callout={speech(positions.right)} onOpenMenu={menuFor(positions.right)} canBlock={signedIn && !!onBlock} bubblePosition="left" showDeck={bidding || !!dealBatch} deckRevealDelay={dealBatch?.cutFrom ? CUT_DURATION : 0}
                                hand={<OpponentHand seat={positions.right} count={counts[positions.right] ?? 0} position="right" batch={dealBatch} />} />
                        </div>
                        {cutting && !panelPause && <CutDeckPanel yourTurn={yourTurn} playerName={state.room.players.find(p => p.seat === game.currentPlayerSeat)?.displayName ?? "—"} busy={busy} onLayout={recordCutLayout} onCut={async position => { setSelectedCut(position); return onCutDeck(position); }} />}
                        {bidding && bid && legal && yourTurn && !automaticPass && !panelPause && !dealBatch && (
                            <BiddingPanel bidding={bid} legalActions={legal} yourSeat={state.yourSeat} busy={busy || !!dealBatch} onBid={onBid} />
                        )}
                        {(playing || collectingTrick) && (
                            <div className="relative z-20">
                                <TrickCollection winner={collectingTrick?.trick.winnerSeat ?? undefined}
                                        trickNumber={collectingTrick?.id}
                                        table={tableRef} final={collectingTrick?.final ?? false} onFinished={finishCollection}>
                                        <CenterTrick trick={collectingTrick?.trick ?? shownTrick} positions={positions}
                                            animate={state.version > initialVersion || !!pendingCard} />
                                </TrickCollection>
                                {pendingCard && !declarationAccepted && <div className="declaration-enter absolute left-1/2 top-[calc(100%+4px)] z-30 w-[min(360px,calc(100vw-32px))] -translate-x-1/2 xl:left-[calc(100%+12px)] xl:top-1/2 xl:translate-x-0 xl:-translate-y-1/2">
                                    <AnnouncementPanel key={keyOf(pendingCard)} announcements={announcements}
                                        beloteCard={canDeclareBelote(pendingCard) ? pendingCard : undefined} busy={busy}
                                        onContinue={async (selected, declareBelote) => {
                                            if (!canAct) return false;
                                            const success = await onPlayCard(pendingCard, declareBelote, selected);
                                            if (success) setDeclarationAccepted(true);
                                            return success;
                                        }} />
                                </div>}
                            </div>
                        )}
                    </div>

                    {!cutting && <div className="sm:px-5">
                        <div role="group" tabIndex={-1} data-turn={canChooseCard || undefined} aria-label={spectating ? undefined : t("Твоите карти")} data-hand-target={spectating ? undefined : positions.bottom}
                            className="outline-none relative @container h-[90px] translate-y-3 [--card-height:102px] [--card-width:68px] [--fan-clearance:128px] sm:h-[132px] sm:translate-y-9 sm:[--card-height:135px] sm:[--card-width:92px] sm:[--fan-clearance:174px]">
                            {showDropButton && <button type="button" aria-label={t("Свали картите")}
                                disabled={!canAct || !!pendingCard} onClick={() => void onDropRemaining()}
                                className="absolute bottom-full left-1/2 z-10 mb-3 min-h-11 -translate-x-1/2 cursor-pointer rounded-xl border border-gold-500/40 bg-[var(--felt-panel)] px-4 text-sm font-semibold text-gold-400 transition-colors hover:bg-[var(--felt-panel-active)] disabled:cursor-default disabled:opacity-40">
                                {t("Свали!")}
                            </button>}
                            {sortedHand.map(({ card, handIndex }, i) => {
                                const flight = dealBatch?.flights.find(f => f.seat === positions.bottom && f.handIndex === handIndex);
                                const playable = playing && yourTurn && playableKeys.has(keyOf(card));
                                const { angle, position, maxSpan } = handLayout(i, sortedHand.length);
                                // Reserve room for the card width and the outward sweep of the rotated edges.
                                const offset = `calc(${position} * min(${maxSpan}px, max(0px, 100cqw - var(--fan-clearance))))`;
                                const radians = angle * Math.PI / 180;
                                const outer = sortedHand.length > 2 && (i === 0 || i === sortedHand.length - 1);
                                const top = `calc(var(--card-height) * ${1.55 * (Math.cos(radians) - 1)} + var(--card-width) * ${Math.abs(Math.sin(radians)) / 2} + ${outer ? 4 : 0}px)`;
                                return <div key={keyOf(card)} data-deal-slot={handIndex} data-deal-angle={angle}
                                    style={{ rotate: `${angle}deg`, marginLeft: offset, top }}
                                    className={`absolute left-1/2 top-0 w-[68px] -translate-x-1/2 origin-[50%_155%] sm:w-[92px] ${playing && !dealBatch ? "hand-card" : ""} ${playable ? "[@media(hover:hover)]:hover:z-10" : ""}`}>
                                    <div key={flight ? dealBatch?.id : "rest"}
                                        className={flight ? "dealt-card-reveal" : undefined}
                                        style={flight ? { animationDelay: `${flight.delay + FLIGHT_DURATION - DEAL_REVEAL_LEAD}ms` } : undefined}>
                                    <PlayingCard card={card}
                                        playable={playable}
                                        disabled={busy || !!pendingCard || !!collectingTrick || !!dealBatch || !!panelPause}
                                        onClick={canChooseCard ? () => void play(card) : undefined} />
                                    </div>
                                </div>;
                            })}
                        </div>
                    </div>}
                    <div className="relative z-10 flex justify-center pb-2 sm:pb-1">
                        <div className="relative">
                            <Player seat={positions.bottom} state={state} callout={speech(positions.bottom)} bubblePosition="above" showDeck={bidding || !!dealBatch} deckRevealDelay={dealBatch?.cutFrom ? CUT_DURATION : 0}
                                hand={spectating ? <OpponentHand seat={positions.bottom} count={counts[positions.bottom] ?? 0} position="bottom" batch={dealBatch} /> : undefined} />
                            {!cutting && !spectating && <button type="button" disabled={!!dealBatch} onClick={() => updateSettings({ ascending: !ascending })}
                                aria-label={ascending ? t("Подреди в низходящ ред") : t("Подреди във възходящ ред")}
                                className="absolute left-full top-1/2 ml-2 mt-3 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg border border-gold-400 bg-gold-500 text-felt-950 shadow-md hover:bg-gold-400 active:bg-[#d6ad62] disabled:cursor-default disabled:opacity-60">
                                <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${ascending ? "scale-y-[-1]" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M4 5h8M4 10h6M4 15h4M17 5v14m-3-3 3 3 3-3" />
                                </svg>
                            </button>}
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
