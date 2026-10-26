
import { useEffect, useState } from "react";

import type {
    CardDto,
    RoomSyncSnapshot,
    TrickSnapshot
} from "../types/game";

import PlayingCard from "./PlayingCard";
import BiddingPanel from "./BiddingPanel";

type BidAction = "Pass" | "Bid" | "Contra" | "Recontra";

interface GameTableProps {
    state: RoomSyncSnapshot;
    busy: boolean;
    onBid: (action: BidAction, contract?: string) => Promise<void>;
    onPlayCard: (card: CardDto, belote: boolean) => Promise<boolean>;
    onAnnounce: (
        kind: string,
        suit?: string,
        rank?: string
    ) => Promise<void>;
    onNextDeal: () => Promise<void>;
}

const seats = ["North", "West", "South", "East"];

const suits = ["Clubs", "Diamonds", "Hearts", "Spades"];

const ranks = [
    "Seven", "Eight", "Nine", "Ten",
    "Jack", "Queen", "King", "Ace"
];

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
    partner = false
}: {
    seat: string;
    state: RoomSyncSnapshot;
    partner?: boolean;
}) {
    const person = state.room.players.find(p => p.seat === seat);
    const gamePerson = state.game?.players.find(p => p.seat === seat);

    const active =
        state.game?.currentPlayerSeat === seat &&
        (state.game.phase === "Playing" ||
         state.game.phase === "Bidding");

    const you = seat === state.yourSeat;

    return (
        <div className={[
            "flex min-w-0 max-w-[160px] flex-col items-center",
            "rounded-xl border px-3 py-2.5 text-center",
            "bg-[#0a2925]/95 shadow-xl",
            active
                ? "border-amber-400 ring-2 ring-amber-400/25"
                : "border-white/15"
        ].join(" ")}>
            <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${
                    person?.isConnected
                        ? "bg-emerald-400"
                        : "bg-orange-400"
                }`} />

                <span className="truncate text-sm font-semibold text-white">
                    {person?.displayName ?? seat}
                </span>
            </div>

            <span className="mt-1 text-[11px] text-emerald-100/75">
                {you ? "YOU" : partner ? "PARTNER" : seat}
                {" · "}
                {gamePerson?.cardCount ?? 0} cards
            </span>

            {active && (
                <span className="mt-1 text-[10px] font-bold tracking-wider text-amber-300">
                    CURRENT TURN
                </span>
            )}
        </div>
    );
}

function CenterTrick({
    trick,
    positions
}: {
    trick: TrickSnapshot | null;
    positions: ReturnType<typeof positionsFor>;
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
                        {card && <PlayingCard card={card} small />}
                    </div>
                );
            })}
        </div>
    );
}

export default function GameTable({
    state,
    busy,
    onBid,
    onPlayCard,
    onAnnounce,
    onNextDeal
}: GameTableProps) {
    const game = state.game!;
    const bid = state.bidding;
    const score = state.matchScore;
    const legal = state.legalActions;

    const positions = positionsFor(state.yourSeat);

    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [belote, setBelote] = useState(false);

    const [announcementKind, setAnnouncementKind] =
        useState("Sequence");
    const [announcementSuit, setAnnouncementSuit] =
        useState("Hearts");
    const [announcementRank, setAnnouncementRank] =
        useState("Seven");

    const playing = game.phase === "Playing";
    const bidding = game.phase === "Bidding";
    const scoring = game.phase === "Scoring";

    const yourTurn = game.currentPlayerSeat === state.yourSeat;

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
        !!selected &&
        playableKeys.has(keyOf(selected));

    useEffect(() => {
        if (
            selectedKey &&
            (!game.yourHand.some(c => keyOf(c) === selectedKey) ||
             (playing &&
              yourTurn &&
              !playableKeys.has(selectedKey)))
        ) {
            setSelectedKey(null);
            setBelote(false);
        }
    }, [
        selectedKey,
        game.yourHand,
        playing,
        yourTurn,
        legal
    ]);

    async function submitSelected() {
        if (!selected || !canPlaySelected) return;

        const success = await onPlayCard(selected, belote);

        if (success) {
            setSelectedKey(null);
            setBelote(false);
        }
    }

    const lastTrick = state.completedTricks.at(-1) ?? null;

    const displayedTrick =
        state.currentTrick?.plays.length
            ? state.currentTrick
            : lastTrick;

    const isHost = state.room.players.some(
        p => p.seat === state.yourSeat && p.isHost
    );

    const yourTeam =
        state.yourSeat === "North" ||
        state.yourSeat === "South"
            ? "NorthSouth"
            : "WestEast";

    const yourScore =
        yourTeam === "NorthSouth"
            ? score?.northSouthScore ?? 0
            : score?.westEastScore ?? 0;

    const opponentScore =
        yourTeam === "NorthSouth"
            ? score?.westEastScore ?? 0
            : score?.northSouthScore ?? 0;

    const canAnnounce =
        playing &&
        yourTurn &&
        !busy &&
        (legal?.canAnnounce ?? false);

    return (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">

            {/* Main table area */}
            <div className="min-w-0 space-y-5">

                {/* Match status */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#29463b] bg-[#15251f] px-5 py-4">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#e5be78]">
                            Private match
                        </p>
                        <h2 className="mt-1 text-lg font-semibold text-white">
                            {bid?.contract ??
                             bid?.highestBid ??
                             "Awaiting contract"}
                        </h2>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <span className="rounded-lg bg-[#263d31] px-3 py-2 text-xs font-medium text-[#d2e5d5]">
                            Dealer: {game.dealerSeat}
                        </span>
                        <span className="rounded-lg bg-[#263d31] px-3 py-2 text-xs font-medium text-[#d2e5d5]">
                            {game.phase}
                        </span>
                        <span className="rounded-lg bg-[#473824] px-3 py-2 text-xs font-bold text-[#f5d99c]">
                            ×{bid?.contractMultiplier ?? 1}
                        </span>
                    </div>
                </div>

                {/* Table */}
                <section className="relative isolate flex min-h-[410px] flex-col justify-between overflow-hidden rounded-[36px] border-[9px] border-[#513b2b] bg-[#13563f] p-3 shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:min-h-[520px] sm:p-7">

                    {/* Felt texture made with Tailwind gradients */}
                    <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,#237a56_0%,#14583f_55%,#0a342a_100%)]" />

                    <div className="pointer-events-none absolute inset-5 -z-10 rounded-[110px] border border-white/10 sm:inset-9" />

                    {/* Partner */}
                    <div className="flex justify-center">
                        <Player
                            seat={positions.top}
                            state={state}
                            partner
                        />
                    </div>

                    {/* Opponents and cards */}
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
                        <div className="flex justify-start">
                            <Player seat={positions.left} state={state} />
                        </div>

                        <div className="relative flex flex-col items-center">
                            <CenterTrick
                                trick={displayedTrick}
                                positions={positions}
                            />
                            <span className="mt-1 rounded-full bg-[#092e25]/75 px-3 py-1 text-[11px] text-[#e5f5e9]">
                                {state.currentTrick?.plays.length
                                    ? "Current trick"
                                    : `Tricks: ${state.completedTricks.length}/8`}
                            </span>
                        </div>

                        <div className="flex justify-end">
                            <Player seat={positions.right} state={state} />
                        </div>
                    </div>

                    {/* You */}
                    <div className="flex justify-center">
                        <Player seat={positions.bottom} state={state} />
                    </div>
                </section>

                {/* Hand */}
                <section className="rounded-2xl border border-[#29463b] bg-[#15251f] p-4 sm:p-6">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-[#f6f4eb]">
                                Your hand
                            </h2>
                            <p className="mt-1 text-sm text-[#9dbbac]">
                                {game.yourHand.length} cards
                                {" · "}
                                {playing
                                    ? yourTurn
                                        ? "Choose a highlighted card"
                                        : `Waiting for ${game.currentPlayerSeat}`
                                    : game.phase}
                            </p>
                        </div>

                        {playing && yourTurn && (
                            <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-2 text-xs font-bold text-emerald-300">
                                YOUR TURN
                            </span>
                        )}
                    </div>

                    <div className="flex min-h-[155px] flex-wrap items-end justify-center gap-2">
                        {game.yourHand.map(card => {
                            const playable =
                                playing &&
                                yourTurn &&
                                playableKeys.has(keyOf(card));

                            return (
                                <PlayingCard
                                    key={keyOf(card)}
                                    card={card}
                                    selected={selectedKey === keyOf(card)}
                                    playable={playable}
                                    disabled={busy}
                                    onClick={
                                        playing && yourTurn
                                            ? () => {
                                                setSelectedKey(keyOf(card));
                                                setBelote(false);
                                            }
                                            : undefined
                                    }
                                />
                            );
                        })}
                    </div>

                    {playing && (
                        <div className="mt-6 flex flex-col gap-4 border-t border-[#29463b] pt-5 sm:flex-row sm:items-center sm:justify-between">

                            <label className="flex items-center gap-3 text-sm text-[#d6e5d9]">
                                <input
                                    type="checkbox"
                                    checked={belote}
                                    onChange={e => setBelote(e.target.checked)}
                                    disabled={!canPlaySelected}
                                    className="h-4 w-4 accent-[#e5be78]"
                                />
                                Announce belote
                            </label>

                            <button
                                type="button"
                                disabled={!canPlaySelected}
                                onClick={() => void submitSelected()}
                                className="rounded-xl bg-[#e5be78] px-8 py-3.5 font-bold text-[#17241d] transition hover:bg-[#f5d99c] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                                {selected
                                    ? `Play ${selected.rank} of ${selected.suit}`
                                    : "Select a card"}
                            </button>
                        </div>
                    )}
                </section>
            </div>

            {/* Side panels */}
            <aside className="min-w-0 space-y-5">

                {/* Scoreboard */}
                <section className="overflow-hidden rounded-2xl border border-[#29463b] bg-[#15251f]">
                    <div className="border-b border-[#29463b] px-5 py-4">
                        <h2 className="font-bold text-[#f6f4eb]">
                            Match score
                        </h2>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-[#29463b]">
                        <div className="p-5 text-center">
                            <p className="text-xs font-semibold text-[#9dbbac]">
                                Your team
                            </p>
                            <p className="mt-2 text-4xl font-bold text-[#e5be78]">
                                {yourScore}
                            </p>
                        </div>

                        <div className="p-5 text-center">
                            <p className="text-xs font-semibold text-[#9dbbac]">
                                Opponents
                            </p>
                            <p className="mt-2 text-4xl font-bold text-white">
                                {opponentScore}
                            </p>
                        </div>
                    </div>

                    {!!score?.pendingHangingPoints && (
                        <p className="border-t border-[#29463b] px-5 py-3 text-xs text-amber-300">
                            Hanging: {score.pendingHangingPoints} points
                        </p>
                    )}

                    {score?.matchWinner && (
                        <p className="border-t border-[#29463b] px-5 py-3 text-sm font-bold text-amber-300">
                            Winner: {score.matchWinner}
                        </p>
                    )}
                </section>

                {/* Bidding */}
                {bidding && bid && (
                    <BiddingPanel
                        bidding={bid}
                        yourSeat={state.yourSeat}
                        busy={busy}
                        onBid={onBid}
                    />
                )}

                {/* Announcements */}
                {playing && (
                    <section className="rounded-2xl border border-[#29463b] bg-[#15251f] p-5">
                        <h2 className="text-base font-bold text-white">
                            Announcements
                        </h2>

                        <p className="mt-1 text-xs leading-5 text-[#9dbbac]">
                            Optional before your first card.
                        </p>

                        {canAnnounce && (
                            <div className="mt-4 space-y-3">
                                <select
                                    value={announcementKind}
                                    onChange={e => setAnnouncementKind(e.target.value)}
                                    className="w-full rounded-lg border border-[#365447] bg-[#0c1b17] p-3 text-sm text-white"
                                >
                                    <option value="Sequence">
                                        Tierce / Quarte / Quint
                                    </option>
                                    <option value="FourOfAKind">
                                        Four of a kind
                                    </option>
                                </select>

                                {announcementKind === "Sequence" && (
                                    <select
                                        value={announcementSuit}
                                        onChange={e => setAnnouncementSuit(e.target.value)}
                                        className="w-full rounded-lg border border-[#365447] bg-[#0c1b17] p-3 text-sm text-white"
                                    >
                                        {suits.map(suit => (
                                            <option key={suit} value={suit}>
                                                {suit}
                                            </option>
                                        ))}
                                    </select>
                                )}

                                <select
                                    value={announcementRank}
                                    onChange={e => setAnnouncementRank(e.target.value)}
                                    className="w-full rounded-lg border border-[#365447] bg-[#0c1b17] p-3 text-sm text-white"
                                >
                                    {ranks.map(rank => (
                                        <option key={rank} value={rank}>
                                            {rank}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void onAnnounce(
                                        announcementKind,
                                        announcementKind === "Sequence"
                                            ? announcementSuit
                                            : undefined,
                                        announcementRank
                                    )}
                                    className="w-full rounded-lg border border-[#e5be78]/50 bg-[#e5be78]/10 py-3 text-sm font-bold text-[#e5be78] hover:bg-[#e5be78]/20 disabled:opacity-40"
                                >
                                    Declare
                                </button>
                            </div>
                        )}

                        {!canAnnounce && (
                            <p className="mt-4 text-xs text-[#9dbbac]">
                                The announcement window is not currently open.
                            </p>
                        )}

                        {state.announcements.length > 0 && (
                            <div className="mt-4 space-y-2 border-t border-[#29463b] pt-4">
                                {state.announcements.map((claim, i) => (
                                    <p key={i} className="text-xs text-[#d6e5d9]">
                                        {claim.seat}: {claim.kind}
                                        {" · "}
                                        {claim.points} claimed
                                    </p>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Next deal */}
                {scoring && (
                    <section className="rounded-2xl border border-[#29463b] bg-[#15251f] p-5">
                        <h2 className="text-lg font-bold text-white">
                            Deal complete
                        </h2>

                        <p className="my-3 text-sm text-[#9dbbac]">
                            Scores have been updated.
                        </p>

                        {!score?.matchWinner && (
                            <button
                                type="button"
                                disabled={!isHost || busy}
                                onClick={() => void onNextDeal()}
                                className="w-full rounded-lg bg-[#e5be78] py-3 font-bold text-[#17241d] disabled:opacity-40"
                            >
                                {isHost
                                    ? "Start next deal"
                                    : "Waiting for host"}
                            </button>
                        )}
                    </section>
                )}
            </aside>
        </div>
    );
}
