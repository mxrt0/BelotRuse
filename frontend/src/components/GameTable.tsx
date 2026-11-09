
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import type {
    CardDto,
    RoomSyncSnapshot,
    TrickSnapshot
} from "../types/game";

import PlayingCard from "./PlayingCard";
import CardBack from "./CardBack";
import BiddingPanel from "./BiddingPanel";

import type { AvailableAnnouncement } from "../types/game";
import type { VisibleCallout } from "../types/game";
import AnnouncementPanel from "./AnnouncementPanel";
import DealConclusion from "./DealConclusion";
import MatchScorePanel from "./MatchScorePanel";
import PlayerSpeechBubble from "./PlayerSpeechBubble";
import ActionTimer from "./ActionTimer";
import { calloutText } from "../services/callouts";
import CutDeckPanel from "./CutDeckPanel";
import OpponentHand from "./OpponentHand";
import DealAnimation from "./DealAnimation";
import { DEAL_REVEAL_LEAD, FLIGHT_DURATION, planDeal } from "../services/dealing";
import type { DealBatch } from "../services/dealing";

type BidAction = "Pass" | "Bid" | "Contra" | "Recontra";

interface GameTableProps {
    state: RoomSyncSnapshot;
    callouts?: VisibleCallout[];
    busy: boolean;
    onBid: (action: BidAction, contract?: string) => Promise<void>;
    onPlayCard: (card: CardDto, belote: boolean) => Promise<boolean>;
    onAnnounce: (
        announcements: AvailableAnnouncement[]
    ) => Promise<boolean>;
    onNextDeal: () => Promise<void>;
    onDropRemaining: () => Promise<void>;
    onCutDeck: (position: number) => Promise<boolean>;
}

const seats = ["North", "West", "South", "East"];
const suitOrder = ["Clubs", "Diamonds", "Spades", "Hearts"];
const plainRanks = ["Seven", "Eight", "Nine", "Jack", "Queen", "King", "Ten", "Ace"];
const trumpRanks = ["Seven", "Eight", "Queen", "King", "Ten", "Ace", "Nine", "Jack"];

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
    bubblePosition = "above"
}: {
    seat: string;
    state: RoomSyncSnapshot;
    callout?: string;
    hand?: ReactNode;
    bubblePosition?: "above" | "below" | "left" | "right";
}) {
    const person = state.room.players.find(p => p.seat === seat);
    const lastAction = state.bidding?.lastActions?.[seat];
    const lastBid = lastAction && calloutText({ roomCode: state.room.code, seat, ...lastAction });
    const positions = positionsFor(state.yourSeat);
    const dealer = state.game?.dealerSeat === seat;
    const deckAngle = seat === positions.top ? 180
        : seat === positions.left ? 90
        : seat === positions.right ? -90 : 0;

    const active =
        state.game?.currentPlayerSeat === seat &&
        (state.game.phase === "Playing" ||
         state.game.phase === "Bidding" || state.game.phase === "Cutting");

    return (
        <div className={[
            "relative isolate flex w-[76px] flex-col items-center px-2 py-2 text-center sm:w-24",
            callout ? "z-50" : ""
        ].join(" ")}>
            <div className="relative mb-1 h-14 w-14 sm:h-[72px] sm:w-[72px]">
                {hand}
                {lastBid && <span className="pointer-events-none absolute -top-2 left-1/2 z-10 max-w-[104px] -translate-x-1/2 -translate-y-full truncate rounded bg-[#e5be78] px-2 py-0.5 text-[10px] font-bold uppercase leading-4 text-[#17241d] shadow-sm sm:max-w-32 sm:text-xs"
                    title={lastBid.toLocaleUpperCase("bg-BG")}>{lastBid}</span>}
                <svg aria-hidden="true" viewBox="0 0 48 48" className={`relative h-full w-full rounded-md border bg-[#315c50] text-[#c3d7cd] shadow-sm ${active ? "border-amber-300 ring-2 ring-amber-300/30" : "border-white/25"}`} fill="currentColor">
                    <circle cx="24" cy="16" r="9" />
                    <path d="M6 48v-5a18 18 0 0 1 36 0v5Z" />
                </svg>
                {dealer && <span aria-label="Раздаващ" title="Раздаващ"
                    className="pointer-events-none absolute -bottom-1 -right-2 z-10 grid size-5 place-items-center rounded-full border border-[#fff0bc] bg-[#edae2d] text-xs font-bold leading-none text-[#17241d] shadow-sm sm:size-6 sm:text-sm">D</span>}
                {dealer && state.game?.phase !== "Cutting" && state.game?.phase !== "Scoring" &&
                    <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0 [--deck-distance:-168px] sm:[--deck-distance:-204px]"
                        style={{ transform: `rotate(${deckAngle}deg) translateY(var(--deck-distance))` }}>
                    <div data-deal-origin role="img" aria-label="Тесте пред раздаващия"
                        className="absolute h-[100px] w-[67px] -translate-x-1/2 -translate-y-1/2 sm:h-[122px] sm:w-[83px]">
                        {[-6, -3, 0].map((angle, i) => <span key={angle} className="absolute inset-0"
                            style={{ transform: `translate(${i * 2}px, ${-i * 2}px) rotate(${angle}deg)` }}>
                            <CardBack />
                        </span>)}
                    </div>
                    </div>}
                {callout && <PlayerSpeechBubble text={callout} position={bubblePosition} name={person?.displayName ?? seat} />}
            </div>
            <span className="relative max-w-full truncate rounded bg-[#154536]/85 px-1.5 text-xs font-semibold text-white sm:text-sm">
                {person?.displayName ?? seat}
            </span>
            <div className="relative h-3 w-full [&>div]:absolute [&>div]:bottom-0 [&>div]:left-0 [&>div]:mt-0">
                {active && state.game && <ActionTimer key={state.game.actionDeadlineUtc} game={state.game} />}
            </div>
        </div>
    );
}

function TrickCard({ card, animate, x, y }: { card: CardDto; animate: boolean; x: number; y: number }) {
    const [enter] = useState(animate);
    return <div className={enter ? "trick-card-enter" : undefined}
        style={{ "--play-x": `${x}px`, "--play-y": `${y}px` } as CSSProperties}>
        <PlayingCard card={card} small />
    </div>;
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
                        <TrickCard card={card} animate={animate} x={x * 4} y={y * 4} />
                    </div>
                );
            })}
        </div>
    );
}

export default function GameTable({
    state,
    callouts = [],
    busy,
    onBid,
    onPlayCard,
    onAnnounce,
    onNextDeal,
    onDropRemaining,
    onCutDeck
}: GameTableProps) {
    const game = state.game!;
    const bid = state.bidding;
    const legal = state.legalActions;
    const tableRef = useRef<HTMLElement>(null);
    const [initialVersion] = useState(state.version);
    const counts = Object.fromEntries(game.players.map(player => [player.seat, player.cardCount]));
    const countSignature = seats.map(seat => counts[seat] ?? 0).join(",");
    const [previousDeal, setPreviousDeal] = useState(() => ({ phase: game.phase, counts, signature: countSignature, id: 0 }));
    const [dealBatch, setDealBatch] = useState<DealBatch | null>(null);
    const [panelPause, setPanelPause] = useState<{ id: number; duration: number } | null>(() => {
        const duration = Date.parse(game.actionStartsUtc ?? "") - Date.parse(game.serverTimeUtc);
        return duration > 0 ? { id: 0, duration } : null;
    });

    if (previousDeal.signature !== countSignature || previousDeal.phase !== game.phase) {
        const isDeal = (previousDeal.phase === "Cutting" && (game.phase === "Bidding" || game.phase === "Playing")) ||
            (previousDeal.phase === "Bidding" && game.phase === "Playing");
        const flights = isDeal ? planDeal(previousDeal.counts, game.players, game.dealerSeat) : [];
        if (previousDeal.phase !== game.phase) {
            const allPassed = previousDeal.phase === "Bidding" && game.phase === "Cutting";
            const openingBids = previousDeal.phase === "Cutting" && game.phase === "Bidding";
            const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            const dealDuration = reducedMotion || !flights.length ? 0 : flights.at(-1)!.delay + FLIGHT_DURATION + 60;
            const serverPause = Math.max(0, Date.parse(game.actionStartsUtc ?? "") - Date.parse(game.serverTimeUtc));
            const duration = Number.isFinite(serverPause) ? serverPause
                : allPassed ? 4000 : openingBids ? dealDuration + 1200 : 0;
            setPanelPause(duration > 0 ? { id: previousDeal.id + 1, duration } : null);
        }
        setPreviousDeal({ phase: game.phase, counts, signature: countSignature, id: previousDeal.id + 1 });
        setDealBatch(flights.length ? { id: previousDeal.id + 1, flights } : null);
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
    const speech = (seat: string) => callouts.filter(call => call.roomCode === state.room.code && call.seat === seat)
        .map(call => call.text).join(" · ");

    const [ascending, setAscending] = useState(false);
    const [belote, setBelote] = useState(false);
    const [showCompletedTrick, setShowCompletedTrick] =
    useState(false);

    const playing = game.phase === "Playing";
    const bidding = game.phase === "Bidding";
    const scoring = game.phase === "Scoring";
    const cutting = game.phase === "Cutting";

    const yourTurn = game.currentPlayerSeat === state.yourSeat;
    const [announcementsDismissed, setAnnouncementsDismissed] = useState(false);
    const showAnnouncements = playing && yourTurn && !dealBatch && !panelPause && !announcementsDismissed &&
        (legal?.availableAnnouncements.length ?? 0) > 0;

    const playableKeys = new Set(
        legal?.playableCards.map(keyOf) ?? []
    );

    const contract = bid?.contract ?? bid?.highestBid;
    const strength = (card: CardDto) =>
        (contract === "AllTrump" || contract === card.suit ? trumpRanks : plainRanks).indexOf(card.rank);
    const sortedHand = game.yourHand.map((card, handIndex) => ({ card, handIndex }))
        .sort((a, b) => suitOrder.indexOf(a.card.suit) - suitOrder.indexOf(b.card.suit) ||
            (ascending ? 1 : -1) * (strength(a.card) - strength(b.card)));
    const canAct = playing && yourTurn && !busy && !dealBatch && !panelPause && !showAnnouncements;
    const canDeclareBelote = (card: CardDto) =>
        playableKeys.has(keyOf(card)) &&
        (contract === "AllTrump" || contract === card.suit) &&
        (card.rank === "King" || card.rank === "Queen") &&
        game.yourHand.some(other => other.suit === card.suit &&
            other.rank === (card.rank === "King" ? "Queen" : "King"));
    const showBelote = playing && yourTurn && game.yourHand.some(canDeclareBelote);
    if (!showBelote && belote) setBelote(false);

    const completedCount = state.completedTricks.length;
    const [previousCompletedCount, setPreviousCompletedCount] =
        useState(completedCount);
    const [previousPhase, setPreviousPhase] = useState(game.phase);
    if (game.phase !== previousPhase) {
        setPreviousPhase(game.phase);
        if (cutting || bidding) setAnnouncementsDismissed(false);
    }

    // Adjust local state when a new server snapshot changes the trick count.
    // Initial snapshots establish the count without replaying old tricks.
    if (completedCount !== previousCompletedCount) {
        if (completedCount < previousCompletedCount) setAnnouncementsDismissed(false);
        setPreviousCompletedCount(completedCount);
        setShowCompletedTrick(completedCount > previousCompletedCount);
    }

    useEffect(() => {
        if (!showCompletedTrick) return;

        const timeout = window.setTimeout(() => {
            setShowCompletedTrick(false);
        }, 1400);

        return () => window.clearTimeout(timeout);
    }, [completedCount, showCompletedTrick]);

    async function play(card: CardDto) {
        if (!canAct || !playableKeys.has(keyOf(card))) return;
        if (await onPlayCard(card, belote && canDeclareBelote(card))) setBelote(false);
    }

    const lastTrick = state.completedTricks.at(-1) ?? null;

    const displayedTrick: TrickSnapshot | null =
        state.currentTrick?.plays.length
            ? state.currentTrick
            : showCompletedTrick
            ? lastTrick
            : null;


    return (
        <section ref={tableRef} aria-label="Маса за белот" className={`relative isolate rounded-2xl border border-[#63796d] bg-[#13563f] shadow-2xl sm:rounded-3xl ${scoring ? "" : "flex min-h-[var(--table-min-height,0px)] flex-col"}`}>
            {dealBatch && <DealAnimation key={dealBatch.id} batch={dealBatch} table={tableRef} />}
            <div className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[radial-gradient(ellipse_at_center,#237a56_0%,#14583f_55%,#0a342a_100%)]" />
            <div className="sticky top-2 z-30 h-0">
                <div className="absolute left-2 top-2 w-28 sm:left-4 sm:top-4 sm:w-44">
                    <MatchScorePanel state={state} />
                </div>
            </div>

            {scoring ? (
                <div className="mx-auto max-w-3xl px-3 pb-5 pt-40 sm:px-6">
                    <DealConclusion key={state.dropReveal?.endsAtUtc ?? "results"} state={state} busy={busy} onNextDeal={onNextDeal}
                        seats={[positions.top, positions.left, positions.right, positions.bottom]} />
                </div>
            ) : (
                <>
                    <div className="flex justify-center pb-2 pt-5 sm:pt-6">
                        <Player seat={positions.top} state={state} callout={speech(positions.top)} bubblePosition="right"
                            hand={<OpponentHand seat={positions.top} count={counts[positions.top] ?? 0} position="top" batch={dealBatch} />} />
                    </div>
                    <div className={`flex flex-1 flex-col items-center justify-center px-3 ${cutting ? "min-h-[398px] sm:min-h-[420px]" : "min-h-[288px]"}`}>
                        <div className="pointer-events-none absolute inset-x-2 top-1/2 flex -translate-y-1/2 items-start justify-between sm:inset-x-6">
                            <Player seat={positions.left} state={state} callout={speech(positions.left)} bubblePosition="right"
                                hand={<OpponentHand seat={positions.left} count={counts[positions.left] ?? 0} position="left" batch={dealBatch} />} />
                            <Player seat={positions.right} state={state} callout={speech(positions.right)} bubblePosition="left"
                                hand={<OpponentHand seat={positions.right} count={counts[positions.right] ?? 0} position="right" batch={dealBatch} />} />
                        </div>
                        {cutting && !panelPause && !callouts.some(call => call.roomCode === state.room.code && call.kind === "Pass") && <CutDeckPanel yourTurn={yourTurn} playerName={state.room.players.find(p => p.seat === game.currentPlayerSeat)?.displayName ?? "—"} busy={busy} onCut={onCutDeck} />}
                        {bidding && bid && legal && yourTurn && !panelPause && !dealBatch && (
                            <BiddingPanel bidding={bid} legalActions={legal} yourSeat={state.yourSeat} busy={busy || !!dealBatch} onBid={onBid} />
                        )}
                        {playing && (
                            <div className={`relative ${showCompletedTrick && !state.currentTrick?.plays.length ? "opacity-80" : ""}`}>
                                <CenterTrick trick={displayedTrick} positions={positions} animate={state.version > initialVersion} />
                                {showAnnouncements && <div className="absolute left-1/2 top-1/2 z-20 w-[min(440px,calc(100vw-48px))] -translate-x-1/2 -translate-y-1/2">
                                    <AnnouncementPanel announcements={legal!.availableAnnouncements} busy={busy}
                                        onContinue={async announcements => {
                                            const success = announcements.length === 0 || await onAnnounce(announcements);
                                            if (success) setAnnouncementsDismissed(true);
                                            return success;
                                        }} />
                                </div>}
                            </div>
                        )}
                    </div>

                    {!cutting && <div className="px-2 sm:px-5">
                        <div aria-label="Вашите карти" data-hand-target={positions.bottom}
                            className="relative h-[110px] translate-y-7 [--card-height:112px] [--card-width:75px] sm:h-[132px] sm:translate-y-9 sm:[--card-height:135px] sm:[--card-width:92px]">
                            {sortedHand.map(({ card, handIndex }, i) => {
                                const flight = dealBatch?.flights.find(f => f.seat === positions.bottom && f.handIndex === handIndex);
                                const playable = playing && yourTurn && playableKeys.has(keyOf(card));
                                const spread = i - (game.yourHand.length - 1) / 2;
                                const angle = spread * 5;
                                const radians = angle * Math.PI / 180;
                                const outer = game.yourHand.length > 2 && (i === 0 || i === game.yourHand.length - 1);
                                const top = `calc(var(--card-height) * ${1.8 * (Math.cos(radians) - 1)} + var(--card-width) * ${Math.abs(Math.sin(radians)) / 2} + ${outer ? 5 : 0}px)`;
                                const spacing = game.yourHand.length > 1 ? 128 / (game.yourHand.length - 1) : 0;
                                return <div key={keyOf(card)} data-deal-slot={handIndex} data-deal-angle={angle}
                                    style={{ rotate: `${angle}deg`, marginLeft: `${spread * spacing}px`, top }}
                                    className={`absolute left-1/2 top-0 w-[75px] -translate-x-1/2 origin-[50%_180%] focus-within:z-20 sm:w-[92px] ${playable ? "hover:z-10" : ""}`}>
                                    <div key={flight ? dealBatch?.id : "rest"}
                                        className={flight ? "dealt-card-reveal" : undefined}
                                        style={flight ? { animationDelay: `${flight.delay + FLIGHT_DURATION - DEAL_REVEAL_LEAD}ms` } : undefined}>
                                    <PlayingCard card={card}
                                        playable={playable}
                                        disabled={busy || showAnnouncements || !!dealBatch || !!panelPause}
                                        onClick={playing && yourTurn ? () => void play(card) : undefined} />
                                    </div>
                                </div>;
                            })}
                        </div>
                    </div>}
                    <div className="relative z-10 flex justify-center pb-1">
                        <div className="relative">
                            <Player seat={positions.bottom} state={state} callout={speech(positions.bottom)} bubblePosition="above" />
                            {!cutting && <button type="button" disabled={!!dealBatch} onClick={() => setAscending(value => !value)}
                                aria-label={ascending ? "Първо силните карти" : "Първо слабите карти"}
                                className="absolute left-full top-1/2 ml-2 mt-3 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg border border-[#f5d99c] bg-[#e5be78] text-[#17241d] shadow-md hover:bg-[#f5d99c] active:bg-[#d6ad62] disabled:cursor-default disabled:opacity-60">
                                <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${ascending ? "scale-y-[-1]" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M4 5h8M4 10h6M4 15h4M17 5v14m-3-3 3 3 3-3" />
                                </svg>
                            </button>}
                            {playing && yourTurn && <div className="absolute right-full top-1/2 mr-2 flex w-max -translate-y-1/2 flex-col gap-2">
                                {showBelote && <label className="flex items-center gap-1.5 text-xs text-emerald-50">
                                    <input type="checkbox" checked={belote} onChange={e => setBelote(e.target.checked)} disabled={!canAct} className="size-4 accent-amber-400" />Белот
                                </label>}
                                {legal?.canDropRemaining && <button type="button" disabled={!canAct} onClick={() => void onDropRemaining()} className="cursor-pointer rounded-lg border border-[#e5be78]/60 bg-black/20 px-2 py-2 text-xs font-semibold text-[#f5d99c] disabled:opacity-40">Свали картите</button>}
                            </div>}
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}
