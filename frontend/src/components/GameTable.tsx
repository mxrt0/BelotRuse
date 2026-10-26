
import { useEffect, useState } from "react";
import type {
    CardDto,
    RoomSyncSnapshot,
    TrickSnapshot
} from "../types/game";

import PlayingCard from "./PlayingCard";
import BiddingPanel from "./BiddingPanel";

interface GameTableProps {
    state: RoomSyncSnapshot;
    busy: boolean;
    onBid: (
        action: "Pass" | "Bid" | "Contra" | "Recontra",
        contract?: string
    ) => Promise<void>;
    onPlayCard: (
        card: CardDto,
        announceBelote: boolean
    ) => Promise<void>;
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

const symbols: Record<string, string> = {
    Clubs: "♣",
    Diamonds: "♦",
    Hearts: "♥",
    Spades: "♠"
};

function cardKey(card: CardDto): string {
    return `${card.suit}-${card.rank}`;
}

function relativeSeats(yourSeat: string) {
    const index = seats.indexOf(yourSeat);

    return {
        bottom: yourSeat,
        right: seats[(index + 1) % 4],
        top: seats[(index + 2) % 4],
        left: seats[(index + 3) % 4]
    };
}

function PlayerBadge({
    seat,
    state,
    compact = false
}: {
    seat: string;
    state: RoomSyncSnapshot;
    compact?: boolean;
}) {
    const player = state.room.players.find(
        (p) => p.seat === seat
    );

    const gamePlayer = state.game?.players.find(
        (p) => p.seat === seat
    );

    const isTurn =
        state.game?.currentPlayerSeat === seat &&
        state.game.phase !== "Scoring";

    return (
        <div
            className={[
                "flex min-w-0 flex-col items-center gap-1 rounded-xl",
                "border bg-felt-950/85 text-center shadow-lg",
                compact ? "px-2 py-2" : "px-3 py-2.5",
                isTurn
                    ? "border-gold-500 ring-2 ring-gold-500/30"
                    : "border-white/15"
            ].join(" ")}
        >
            <div className="max-w-28 truncate text-xs font-bold text-slate-100 sm:text-sm">
                {player?.displayName ?? seat}
            </div>

            <div className="text-[11px] text-slate-300">
                {seat === state.yourSeat
                    ? "You"
                    : seat}
                {" · "}
                {gamePlayer?.cardCount ?? 0} cards
            </div>

            {isTurn && (
                <span className="text-[10px] font-bold text-gold-400">
                    PLAYING
                </span>
            )}

            {player && !player.isConnected && (
                <span className="text-[10px] text-amber-400">
                    Disconnected
                </span>
            )}
        </div>
    );
}

function TableTrick({
    trick,
    positions
}: {
    trick: TrickSnapshot | null;
    positions: ReturnType<typeof relativeSeats>;
}) {
    const played = (seat: string) =>
        trick?.plays.find((p) => p.seat === seat);

    const placement = [
        { seat: positions.top, className: "col-start-2 row-start-1" },
        { seat: positions.left, className: "col-start-1 row-start-2" },
        { seat: positions.right, className: "col-start-3 row-start-2" },
        { seat: positions.bottom, className: "col-start-2 row-start-3" }
    ];

    return (
        <div className="grid grid-cols-[3rem_3rem_3rem] grid-rows-[5.25rem_5.25rem_5.25rem] items-center justify-items-center gap-1 sm:grid-cols-[3.5rem_3.5rem_3.5rem]">
            {placement.map(({ seat, className }) => {
                const play = played(seat);

                return (
                    <div key={seat} className={className}>
                        {play && (
                            <PlayingCard
                                card={play.card}
                                small
                            />
                        )}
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
    const bidding = state.bidding;
    const score = state.matchScore;

    const positions = relativeSeats(state.yourSeat);

    const [selectedCard, setSelectedCard] =
        useState<string | null>(null);

    const [announceBelote, setAnnounceBelote] =
        useState(false);

    const [announcementKind, setAnnouncementKind] =
        useState("Sequence");

    const [announcementSuit, setAnnouncementSuit] =
        useState("Clubs");

    const [announcementRank, setAnnouncementRank] =
        useState("Seven");

    const yourTurn =
        game.currentPlayerSeat === state.yourSeat;

    const playing = game.phase === "Playing";
    const scoring = game.phase === "Scoring";

    const canPlay = playing && yourTurn && !busy;

    const selected = game.yourHand.find(
        (card) => cardKey(card) === selectedCard
    );

    useEffect(() => {
        // Clear old selections when the authoritative hand changes.
        if (
            selectedCard &&
            !game.yourHand.some(
                (card) => cardKey(card) === selectedCard
            )
        ) {
            setSelectedCard(null);
            setAnnounceBelote(false);
        }
    }, [game.yourHand, selectedCard]);

    const playSelected = async () => {
        if (!selected || !canPlay) return;

        await onPlayCard(selected, announceBelote);
        setSelectedCard(null);
        setAnnounceBelote(false);
    };

    const submitAnnouncement = async () => {
        await onAnnounce(
            announcementKind,
            announcementKind === "Sequence"
                ? announcementSuit
                : undefined,
            announcementRank
        );
    };

    // After completing a trick, the engine archives it.
    // Display the latest one until a new trick starts.
    const lastTrick =
        state.completedTricks.at(-1) ?? null;

    const displayedTrick =
        state.currentTrick?.plays.length
            ? state.currentTrick
            : lastTrick;

    const showingCompletedTrick =
        !state.currentTrick?.plays.length &&
        lastTrick !== null;

    const isHost = state.room.players.some(
        (p) =>
            p.seat === state.yourSeat &&
            p.isHost
    );

    const canStartNextDeal =
        scoring &&
        isHost &&
        !score?.matchWinner &&
        !busy;

    return (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0 space-y-5">
                {/* Match information */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                        ["Phase", game.phase],
                        [
                            "Contract",
                            bidding?.contract ??
                                bidding?.highestBid ??
                                "Not selected"
                        ],
                        ["Dealer", game.dealerSeat],
                        [
                            "Multiplier",
                            `×${bidding?.contractMultiplier ?? 1}`
                        ]
                    ].map(([label, value]) => (
                        <div
                            key={label}
                            className="rounded-xl border border-felt-700 bg-felt-800 px-4 py-3"
                        >
                            <p className="mb-1 text-xs text-muted">
                                {label}
                            </p>
                            <strong className="text-sm">
                                {value}
                            </strong>
                        </div>
                    ))}
                </div>

                {/* Felt playing table */}
                <section className="relative flex min-h-97.5 flex-col justify-between overflow-hidden rounded-4xl 
                    border-8 border-[#493525] bg-[#15543c] px-2 py-4 shadow-2xl shadow-black/30 sm:min-h-117.5 sm:px-7">
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,#277953_0%,#15543c_65%,#0c3628_100%)]" />

                    <div className="relative z-10 flex justify-center">
                        <PlayerBadge
                            seat={positions.top}
                            state={state}
                        />
                    </div>

                    <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
                        <div className="flex justify-start">
                            <PlayerBadge
                                seat={positions.left}
                                state={state}
                                compact
                            />
                        </div>

                        <div className="relative flex flex-col items-center">
                            <TableTrick
                                trick={displayedTrick}
                                positions={positions}
                            />

                            <p className="absolute -bottom-5 whitespace-nowrap text-[11px] text-emerald-100">
                                {showingCompletedTrick
                                    ? `Last trick · Won by ${
                                        displayedTrick?.winnerSeat ??
                                        "—"
                                    }`
                                    : `Tricks completed: ${
                                        state.completedTricks.length
                                    } / 8`}
                            </p>
                        </div>

                        <div className="flex justify-end">
                            <PlayerBadge
                                seat={positions.right}
                                state={state}
                                compact
                            />
                        </div>
                    </div>

                    <div className="relative z-10 flex justify-center">
                        <PlayerBadge
                            seat={positions.bottom}
                            state={state}
                        />
                    </div>
                </section>

                {/* Your private hand */}
                <section className="rounded-2xl border border-felt-700 bg-felt-800 p-4 sm:p-6">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-lg font-bold">
                                Your hand
                            </h2>
                            <p className="mt-1 text-xs text-muted">
                                {game.yourHand.length} cards
                                {" · "}
                                {yourTurn
                                    ? "Your turn"
                                    : `Waiting for ${game.currentPlayerSeat}`}
                            </p>
                        </div>

                        {playing && yourTurn && (
                            <span className="rounded-full bg-gold-500/15 px-3 py-1 text-xs font-bold text-gold-400">
                                YOUR TURN
                            </span>
                        )}
                    </div>

                    <div className="flex min-h-36 flex-wrap items-end justify-center gap-1.5 sm:gap-2">
                        {game.yourHand.map((card) => (
                            <PlayingCard
                                key={cardKey(card)}
                                card={card}
                                selected={
                                    selectedCard === cardKey(card)
                                }
                                disabled={!canPlay}
                                onClick={() => {
                                    setSelectedCard(cardKey(card));
                                    setAnnounceBelote(false);
                                }}
                            />
                        ))}
                    </div>

                    {playing && (
                        <div className="mt-6 flex flex-col items-center gap-4 border-t border-felt-700 pt-5">
                            <label className="flex items-center gap-2 text-sm text-slate-300">
                                <input
                                    type="checkbox"
                                    checked={announceBelote}
                                    onChange={(e) =>
                                        setAnnounceBelote(e.target.checked)
                                    }
                                    disabled={!canPlay || !selected}
                                    className="accent-amber-500"
                                />
                                Announce belote with this card
                            </label>

                            <button
                                type="button"
                                disabled={!canPlay || !selected}
                                onClick={() => void playSelected()}
                                className="w-full max-w-xs cursor-pointer rounded-xl bg-gold-500 px-6 py-3 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Play selected card
                            </button>
                        </div>
                    )}
                </section>
            </div>

            {/* Right sidebar */}
            <aside className="min-w-0 space-y-5">
                {/* Scoreboard */}
                <section className="rounded-2xl border border-felt-700 bg-felt-800 p-5">
                    <h2 className="mb-4 text-lg font-bold">
                        Scoreboard
                    </h2>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between rounded-lg bg-felt-900 p-4">
                            <div>
                                <p className="font-semibold">
                                    North / South
                                </p>
                                <p className="text-xs text-muted">
                                    Team 1
                                </p>
                            </div>
                            <strong className="text-2xl text-gold-400">
                                {score?.northSouthScore ?? 0}
                            </strong>
                        </div>

                        <div className="flex items-center justify-between rounded-lg bg-felt-900 p-4">
                            <div>
                                <p className="font-semibold">
                                    West / East
                                </p>
                                <p className="text-xs text-muted">
                                    Team 2
                                </p>
                            </div>
                            <strong className="text-2xl text-gold-400">
                                {score?.westEastScore ?? 0}
                            </strong>
                        </div>
                    </div>

                    {!!score?.pendingHangingPoints && (
                        <p className="mt-4 text-xs text-amber-300">
                            Hanging points:{" "}
                            {score.pendingHangingPoints}
                        </p>
                    )}

                    {score?.matchWinner && (
                        <p className="mt-4 rounded-lg bg-gold-500/15 p-3 text-sm font-bold text-gold-400">
                            Match winner: {score.matchWinner}
                        </p>
                    )}
                </section>

                {/* Bidding */}
                {game.phase === "Bidding" && bidding && (
                    <BiddingPanel
                        bidding={bidding}
                        yourSeat={state.yourSeat}
                        busy={busy}
                        onBid={onBid}
                    />
                )}

                {/* Announcements */}
                {playing && (
                    <section className="rounded-2xl border border-felt-700 bg-felt-800 p-5">
                        <h2 className="mb-2 text-lg font-bold">
                            Announcements
                        </h2>

                        <p className="mb-5 text-xs leading-5 text-muted">
                            Optional before playing your first card
                            of the deal. The server checks the timing
                            and combination.
                        </p>

                        <select
                            value={announcementKind}
                            onChange={(e) =>
                                setAnnouncementKind(e.target.value)
                            }
                            className="mb-3 w-full rounded-lg border border-felt-700 bg-felt-900 p-3 text-sm"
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
                                onChange={(e) =>
                                    setAnnouncementSuit(e.target.value)
                                }
                                className="mb-3 w-full rounded-lg border border-felt-700 bg-felt-900 p-3 text-sm"
                            >
                                {suits.map((suit) => (
                                    <option key={suit} value={suit}>
                                        {symbols[suit]} {suit}
                                    </option>
                                ))}
                            </select>
                        )}

                        <select
                            value={announcementRank}
                            onChange={(e) =>
                                setAnnouncementRank(e.target.value)
                            }
                            className="mb-4 w-full rounded-lg border border-felt-700 bg-felt-900 p-3 text-sm"
                        >
                            {ranks.map((rank) => (
                                <option key={rank} value={rank}>
                                    {rank}
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            disabled={!canPlay}
                            onClick={() =>
                                void submitAnnouncement()
                            }
                            className="w-full cursor-pointer rounded-lg border border-gold-500/40 bg-gold-500/10 px-4 py-3 text-sm font-bold text-gold-400 transition hover:bg-gold-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Declare announcement
                        </button>

                        {state.announcements.length > 0 && (
                            <div className="mt-5 border-t border-felt-700 pt-4">
                                <p className="mb-3 text-xs text-muted">
                                    Declared combinations
                                </p>

                                {state.announcements.map((claim, index) => (
                                    <p
                                        key={index}
                                        className="mb-2 text-xs text-slate-300"
                                    >
                                        {claim.seat}: {claim.kind}
                                        {" · "}
                                        {claim.points} claimed points
                                    </p>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Deal transition */}
                {scoring && (
                    <section className="rounded-2xl border border-felt-700 bg-felt-800 p-5">
                        <h2 className="mb-2 text-lg font-bold">
                            Deal finished
                        </h2>

                        <p className="mb-5 text-sm text-muted">
                            All eight tricks have been played.
                            The match scores have been updated.
                        </p>

                        {score?.matchWinner ? (
                            <p className="text-gold-400">
                                The match is complete.
                            </p>
                        ) : (
                            <button
                                type="button"
                                disabled={!canStartNextDeal}
                                onClick={() => void onNextDeal()}
                                className="w-full cursor-pointer rounded-lg bg-gold-500 px-4 py-3 font-bold text-felt-950 disabled:cursor-not-allowed disabled:opacity-40"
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
