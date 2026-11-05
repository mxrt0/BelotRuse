
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type {
    CardDto,
    RoomSyncSnapshot,
    TrickSnapshot
} from "../types/game";

import PlayingCard from "./PlayingCard";
import BiddingPanel from "./BiddingPanel";

import type { AvailableAnnouncement } from "../types/game";
import type { VisibleCallout } from "../types/game";
import AnnouncementPanel from "./AnnouncementPanel";
import DealResultsPanel from "./DealResultsPanel";
import MatchScorePanel from "./MatchScorePanel";
import PlayerSpeechBubble from "./PlayerSpeechBubble";
import ActionTimer from "./ActionTimer";
import CutDeckPanel from "./CutDeckPanel";
import OpponentHand from "./OpponentHand";
import DealAnimation from "./DealAnimation";
import { FLIGHT_DURATION, planDeal } from "../services/dealing";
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

function keyOf(card: CardDto): string {
    return `${card.suit}:${card.rank}`;
}

function positionsFor(yourSeat: string) {
    const i = seats.indexOf(yourSeat);

    return {
        bottom: yourSeat,
        left: seats[(i + 1) % 4],
        top: seats[(i + 2) % 4],
        right: seats[(i + 3) % 4]
    };
}

function Player({
    seat,
    state,
    partner = false,
    callout,
    bubblePosition = "above"
}: {
    seat: string;
    state: RoomSyncSnapshot;
    partner?: boolean;
    callout?: string;
    bubblePosition?: "above" | "below" | "left" | "right";
}) {
    const person = state.room.players.find(p => p.seat === seat);

    const active =
        state.game?.currentPlayerSeat === seat &&
        (state.game.phase === "Playing" ||
         state.game.phase === "Bidding" || state.game.phase === "Cutting");

    const you = seat === state.yourSeat;

    return (
        <div className={[
            "relative flex min-w-0 max-w-[76px] sm:max-w-[140px] flex-col items-center",
            "rounded-xl border px-2 py-2 text-center",
            "bg-[#0a2925]/95 shadow-xl",
            active
                ? "border-amber-400 ring-2 ring-amber-400/25"
                : "border-white/15"
        ].join(" ")}>
            {callout && <PlayerSpeechBubble text={callout} position={bubblePosition} name={person?.displayName ?? seat} />}
            <div aria-hidden="true" className="mb-2 flex h-10 w-10 items-end justify-center overflow-hidden rounded-md border border-white/15 bg-[#30473f] text-[#9fb3aa] sm:h-12 sm:w-12">
                <svg viewBox="0 0 48 48" className="h-full w-full" fill="currentColor">
                    <circle cx="24" cy="16" r="9" />
                    <path d="M6 48v-5a18 18 0 0 1 36 0v5Z" />
                </svg>
            </div>
            <span className="max-w-full truncate text-xs font-semibold text-white sm:text-sm">
                {person?.displayName ?? seat}
            </span>
            {(you || partner) && <span className="mt-0.5 text-[10px] text-emerald-100/65">{you ? "You" : "Partner"}</span>}
            {active && state.game && <ActionTimer key={state.game.actionDeadlineUtc} game={state.game} />}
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
    const getCard = (seat: string) =>
        trick?.plays.find(p => p.seat === seat)?.card;

    const cards = [
        { seat: positions.top, placement: "col-start-2 row-start-1" },
        { seat: positions.left, placement: "col-start-1 row-start-2" },
        { seat: positions.right, placement: "col-start-3 row-start-2" },
        { seat: positions.bottom, placement: "col-start-2 row-start-3" }
    ];

    return (
        <div className="grid grid-cols-[52px_52px_52px] grid-rows-[76px_76px_76px] items-center justify-items-center gap-1 sm:grid-cols-[64px_64px_64px] sm:grid-rows-[92px_92px_92px]">
            {cards.map(({ seat, placement }) => {
                const card = getCard(seat);

                return (
                    <div key={seat} className={placement}>
                        {card && <TrickCard key={keyOf(card)} card={card} animate={animate}
                            x={seat === positions.left ? -90 : seat === positions.right ? 90 : 0}
                            y={seat === positions.top ? -100 : seat === positions.bottom ? 100 : 0} />}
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

    if (previousDeal.signature !== countSignature || previousDeal.phase !== game.phase) {
        const isDeal = (previousDeal.phase === "Cutting" && (game.phase === "Bidding" || game.phase === "Playing")) ||
            (previousDeal.phase === "Bidding" && game.phase === "Playing");
        const flights = isDeal ? planDeal(previousDeal.counts, game.players, game.dealerSeat) : [];
        setPreviousDeal({ phase: game.phase, counts, signature: countSignature, id: previousDeal.id + 1 });
        setDealBatch(flights.length ? { id: previousDeal.id + 1, flights } : null);
    }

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

    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [belote, setBelote] = useState(false);
    const [showCompletedTrick, setShowCompletedTrick] =
    useState(false);

    const playing = game.phase === "Playing";
    const bidding = game.phase === "Bidding";
    const scoring = game.phase === "Scoring";
    const cutting = game.phase === "Cutting";

    const yourTurn = game.currentPlayerSeat === state.yourSeat;
    const [announcementsDismissed, setAnnouncementsDismissed] = useState(false);
    const showAnnouncements = playing && yourTurn && !dealBatch && !announcementsDismissed &&
        (legal?.availableAnnouncements.length ?? 0) > 0;

    const playableKeys = new Set(
        legal?.playableCards.map(keyOf) ?? []
    );

    const selected = game.yourHand.find(
        card => keyOf(card) === selectedKey
    );

    const canPlaySelected =
        playing &&
        yourTurn &&
        !busy &&
        !dealBatch &&
        !showAnnouncements &&
        !!selected &&
        playableKeys.has(keyOf(selected));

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

    if (
        selectedKey &&
        (!selected ||
         (playing && yourTurn && !playableKeys.has(selectedKey)))
    ) {
        setSelectedKey(null);
        setBelote(false);
    }

    async function submitSelected() {
        if (!selected || !canPlaySelected) return;

        const success = await onPlayCard(selected, belote);

        if (success) {
            setSelectedKey(null);
            setBelote(false);
        }
    }

    const lastTrick = state.completedTricks.at(-1) ?? null;

    const displayedTrick: TrickSnapshot | null =
        state.currentTrick?.plays.length
            ? state.currentTrick
            : showCompletedTrick
            ? lastTrick
            : null;


    return (
        <section ref={tableRef} aria-label="Belot table" className="relative isolate rounded-2xl border border-[#63796d] bg-[#13563f] shadow-2xl sm:rounded-3xl">
            {dealBatch && <DealAnimation key={dealBatch.id} batch={dealBatch} table={tableRef} />}
            <div className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[radial-gradient(ellipse_at_center,#237a56_0%,#14583f_55%,#0a342a_100%)]" />
            <div className="sticky top-2 z-30 h-0">
                <div className="absolute left-2 top-2 w-32 sm:left-4 sm:top-4 sm:w-36">
                    <MatchScorePanel state={state} />
                </div>
            </div>

            {scoring ? (
                <div className="mx-auto max-w-3xl px-3 pb-5 pt-40 sm:px-6">
                    <DealResultsPanel state={state} busy={busy} onNextDeal={onNextDeal} />
                </div>
            ) : (
                <>
                    <div className="absolute left-[68%] top-5 flex -translate-x-1/2 flex-col items-center sm:left-1/2 sm:top-6">
                        <Player seat={positions.top} state={state} partner callout={speech(positions.top)} bubblePosition="below" />
                        <OpponentHand seat={positions.top} count={counts[positions.top] ?? 0} batch={dealBatch} />
                    </div>
                    <div className={`absolute left-2 flex flex-col items-center sm:left-6 ${cutting ? "top-28 sm:top-44" : bidding ? "top-36 sm:top-44" : "top-52 sm:top-48"}`}>
                        <Player seat={positions.left} state={state} callout={speech(positions.left)} bubblePosition="right" />
                        <OpponentHand seat={positions.left} count={counts[positions.left] ?? 0} vertical batch={dealBatch} />
                    </div>
                    <div className={`absolute right-2 flex flex-col items-center sm:right-6 ${cutting ? "top-28 sm:top-44" : bidding ? "top-36 sm:top-44" : "top-52 sm:top-48"}`}>
                        <Player seat={positions.right} state={state} callout={speech(positions.right)} bubblePosition="left" />
                        <OpponentHand seat={positions.right} count={counts[positions.right] ?? 0} vertical batch={dealBatch} />
                    </div>

                    <div data-deal-origin className={`flex flex-col items-center justify-center px-3 pb-7 ${cutting ? "min-h-[470px] pt-44 sm:min-h-[480px] sm:pt-40" : "min-h-[500px] pt-52 sm:min-h-[510px] sm:pt-52"}`}>
                        {cutting && <CutDeckPanel yourTurn={yourTurn} playerName={state.room.players.find(p => p.seat === game.currentPlayerSeat)?.displayName ?? game.currentPlayerSeat} busy={busy} onCut={onCutDeck} />}
                        {bidding && bid && (yourTurn ? (
                            <BiddingPanel bidding={bid} legalActions={legal} yourSeat={state.yourSeat} busy={busy || !!dealBatch} onBid={onBid} />
                        ) : (
                            <p role="status" className="text-sm text-emerald-100/75">{state.room.players.find(p => p.seat === game.currentPlayerSeat)?.displayName} is bidding…</p>
                        ))}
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

                    <div className="flex justify-center pb-4">
                        <Player seat={positions.bottom} state={state} callout={speech(positions.bottom)} />
                    </div>
                    {!cutting && <div className="rounded-b-[inherit] border-t border-white/10 bg-black/15 px-2 pb-4 pt-4 sm:px-5">
                        <div aria-label="Your hand" data-hand-target={positions.bottom} className="flex justify-center -space-x-10 pb-2 pt-4 sm:-space-x-5">
                            {game.yourHand.map((card, i) => (
                                <div key={keyOf(card)} className={`relative transition-transform focus-within:z-20 hover:z-10 ${selectedKey === keyOf(card) ? "z-20" : ""}`}>
                                    <div key={dealBatch?.flights.some(f => f.seat === positions.bottom && f.handIndex === i) ? dealBatch.id : "rest"}
                                        className={dealBatch?.flights.some(f => f.seat === positions.bottom && f.handIndex === i) ? "dealt-card-reveal" : undefined}
                                        style={dealBatch?.flights.some(f => f.seat === positions.bottom && f.handIndex === i) ? { animationDelay: `${dealBatch.flights.find(f => f.seat === positions.bottom && f.handIndex === i)!.delay + FLIGHT_DURATION}ms` } : undefined}>
                                    <PlayingCard card={card} selected={selectedKey === keyOf(card)}
                                        playable={playing && yourTurn && playableKeys.has(keyOf(card))}
                                        disabled={busy || showAnnouncements || !!dealBatch}
                                        onClick={playing && yourTurn ? () => { setSelectedKey(keyOf(card)); setBelote(false); } : undefined} />
                                    </div>
                                </div>
                            ))}
                        </div>
                        {playing && <div className="mt-2 flex min-h-11 flex-wrap items-center justify-center gap-3">
                            {yourTurn ? <>
                                {selected && (selected.rank === "King" || selected.rank === "Queen") &&
                                    (bid?.contract === "AllTrump" || bid?.contract === selected.suit) &&
                                    game.yourHand.some(c => c.suit === selected.suit && c.rank === (selected.rank === "King" ? "Queen" : "King")) && (
                                    <label className="flex items-center gap-2 text-xs text-emerald-50">
                                        <input type="checkbox" checked={belote} onChange={e => setBelote(e.target.checked)} disabled={!canPlaySelected} className="h-4 w-4 accent-amber-400" />Belote
                                    </label>
                                )}
                                <button type="button" disabled={!canPlaySelected} onClick={() => void submitSelected()} className="min-w-32 cursor-pointer rounded-lg bg-[#e5be78] px-5 py-2.5 text-sm font-bold text-[#17241d] disabled:cursor-not-allowed disabled:opacity-40">{selected ? "Play card" : "Choose a card"}</button>
                                {legal?.canDropRemaining && <button type="button" disabled={busy} onClick={() => void onDropRemaining()} className="cursor-pointer rounded-lg border border-[#e5be78]/60 bg-black/20 px-4 py-2.5 text-sm font-semibold text-[#f5d99c] disabled:opacity-40">Drop cards</button>}
                            </> : <p role="status" className="text-xs text-emerald-100/65">{state.room.players.find(p => p.seat === game.currentPlayerSeat)?.displayName} is playing…</p>}
                        </div>}
                    </div>}
                </>
            )}
        </section>
    );
}
