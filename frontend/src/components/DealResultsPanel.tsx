import { useState } from "react";
import type { ReactNode } from "react";
import { cardRankLabels, gameNames } from "../services/localization";
import type { DealAnnouncement, RoomSyncSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";
import { teamLabels } from "../services/teams";

const suits = ["Clubs", "Diamonds", "Hearts", "Spades"];
const outcomes = ["Изкарана", "Вътре", "Виси"];

function ResultSuit({ suit }: { suit: string }) {
    return (
        <span role="img" aria-label={gameNames[suit]} className="inline-flex shrink-0 rounded-full bg-[#fff9eb] p-0.5">
            <SuitIcon suit={suit} colored className="size-3 sm:size-4" />
        </span>
    );
}

function Announcement({ cards, points, isCanceled = false }: Pick<DealAnnouncement, "cards" | "points"> & { isCanceled?: boolean }) {
    const suit = cards[0].suit;
    const sameSuit = cards.every(card => card.suit === suit);
    const ranks = sameSuit
        ? [...cards].reverse().map(card => cardRankLabels[card.rank]).join(" ")
        : `${cards.length}x ${cardRankLabels[cards[0].rank]}`;

    return (
        <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 leading-tight">
            {sameSuit && <ResultSuit suit={suit} />}
            <span className={`whitespace-nowrap font-semibold ${isCanceled ? "line-through decoration-red-500 decoration-1" : ""}`}>
                {ranks}
            </span>
            {isCanceled ? <span className="sr-only">Отменено</span> : <span className="text-[#f4bf62]">+{points}</span>}
        </span>
    );
}

// A thin bar that empties until the next deal; the seconds are for screen readers only.
function NextDealBar({ seconds }: { seconds: number }) {
    const [total] = useState(() => Math.max(1, seconds));
    return (
        <div className="px-3 py-2.5">
            <span className="sr-only" role="timer">Следващо раздаване след {seconds} секунди</span>
            <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-[#e5be78] transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
                    style={{ width: `${Math.min(100, (seconds / total) * 100)}%` }} />
            </div>
        </div>
    );
}

function Row({ label, values }: { label: string; values: readonly ReactNode[] }) {
    return (
        <tr className="border-t border-[#e5be78]/30">
            <th scope="row" className="px-2.5 py-2 text-left font-medium uppercase sm:px-4">
                {label}
            </th>
            {values.map((value, index) => (
                <td key={index} className="px-1 py-2 text-center tabular-nums sm:px-2">{value}</td>
            ))}
        </tr>
    );
}

export default function DealResultsPanel({ state, busy, onReturnToLobby, nextDealSeconds }: {
    state: RoomSyncSnapshot;
    busy: boolean;
    onReturnToLobby: () => Promise<void>;
    nextDealSeconds: number | null;
}) {
    const deal = state.lastDealScore;
    if (!deal) return null;

    const us = state.yourSeat === "North" || state.yourSeat === "South" ? 0 : 1;
    const teams = [us, 1 - us] as const;
    const breakdown = [deal.northSouthBreakdown, deal.westEastBreakdown];
    const raw = [deal.northSouthRawPoints, deal.westEastRawPoints];
    const deltas = [deal.northSouthDelta, deal.westEastDelta];
    const penalties = [deal.northSouthKertikPenalty, deal.westEastKertikPenalty];
    const contract = state.bidding?.contract;
    const host = !state.isSpectator && state.room.players.some(player => player.seat === state.yourSeat && player.isHost);
    const labels = teamLabels(state.isSpectator);
    const winner = state.matchScore?.matchWinner;
    const wonMatch = winner === (us === 0 ? "NorthSouth" : "WestEast");
    const complete = breakdown.every(value => value != null);

    function belotes(team: number) {
        const claims = state.dealAnnouncements?.filter(claim => claim.team === team && claim.isBelote);
        if (!claims?.length) return breakdown[team]?.belotePoints ?? 0;
        return (
            <span className="flex flex-wrap justify-center gap-x-2 gap-y-1">
                {claims.map(({ cards, points }, index) => (
                    <span key={index} className="inline-flex items-center gap-1">
                        <ResultSuit suit={cards[0].suit} />
                        <span className="text-[#f4bf62]">+{points}</span>
                    </span>
                ))}
            </span>
        );
    }

    function announcements(team: number) {
        const score = breakdown[team]!;
        const claims = state.dealAnnouncements?.filter(claim => claim.team === team && !claim.isBelote) ?? [];
        if (score.fourAcesPoints) {
            return <Announcement cards={suits.map(suit => ({ suit, rank: "Ace" }))} points={score.fourAcesPoints} />;
        }
        if (!claims.length) return score.announcementPoints;
        return (
            <div className="space-y-1.5">
                {claims.map((claim, index) => <div key={index}><Announcement {...claim} /></div>)}
            </div>
        );
    }

    return (
        <section aria-labelledby="deal-results-title" className="overflow-hidden rounded-xl border border-[#e5be78]/80 bg-[#0c211b]/95 shadow-2xl">
            <h2 id="deal-results-title" className="flex items-center justify-center gap-2 px-2 pb-1 pt-3 text-center text-base font-semibold uppercase sm:pt-4 sm:text-xl">
                {contract && suits.includes(contract) && (
                    <span className="rounded-full bg-[#fff9eb] p-1">
                        <SuitIcon suit={contract} colored className="size-5 sm:size-6" />
                    </span>
                )}
                {deal.contractMultiplier > 1 && <span className="text-[#f4bf62]">{deal.contractMultiplier}×</span>}
                {contract ? gameNames[contract] : "Раздаване"} ({labels[deal.contractTeam === us ? 0 : 1]})
                <span className="text-[#f4bf62]">· {outcomes[deal.outcome]}{deal.isCapot && " · Капо"}</span>
            </h2>

            <table className="w-full table-fixed text-[clamp(0.72rem,3.2vw,0.875rem)] text-[#f6f4eb] sm:text-base">
                <thead>
                    <tr className="text-[#f4bf62]">
                        <th className="w-[34%]"><span className="sr-only">Точки</span></th>
                        <th scope="col" className="w-[33%] py-1.5 text-base font-semibold uppercase sm:text-lg">{labels[0]}</th>
                        <th scope="col" className="w-[33%] py-1.5 text-base font-semibold uppercase sm:text-lg">{labels[1]}</th>
                    </tr>
                </thead>
                <tbody>
                    {complete && <>
                        <Row label="Белоти" values={teams.map(belotes)} />
                        <Row label="Обявяване" values={teams.map(announcements)} />
                        <Row label="От ръцете" values={teams.map(team => {
                            const score = breakdown[team]!;
                            return score.cardPoints + score.lastTrickPoints + score.capotPoints;
                        })} />
                    </>}
                    {!complete && <Row label="Точки" values={teams.map(team => raw[team])} />}
                    {penalties.some(Boolean) && <Row label="Кертик" values={teams.map(team => penalties[team] ? `−${penalties[team]}` : "0")} />}
                    {(deal.hangingPointsAwarded > 0 || deal.hangingPointsAdded > 0) && (
                        <Row label="Висящи" values={teams.map(team => {
                            if (deal.hangingPointsAdded && team === deal.contractTeam) return deal.hangingPointsAdded;
                            if (deal.hangingPointsAwarded && team === deal.winningTeam) return `+${deal.hangingPointsAwarded}`;
                            return "";
                        })} />
                    )}
                    <tr className="bg-[#e5be78] font-bold text-[#17241d]">
                        <th scope="row" className="px-2.5 py-2.5 text-left uppercase sm:px-4">Резултат</th>
                        {teams.map(team => (
                            <td key={team} className="py-2 text-center text-lg tabular-nums sm:text-xl">
                                {deltas[team] + (deal.winningTeam === team ? deal.hangingPointsAwarded : 0)}
                            </td>
                        ))}
                    </tr>
                </tbody>
            </table>

            {winner ? (
                <footer className="space-y-2 px-3 py-3 text-center">
                    <p role="status" className="font-semibold text-[#e5be78]">{state.isSpectator ? `Печелят ${labels[wonMatch ? 0 : 1]}` : wonMatch ? "Ние печелим" : "Вие печелите"}</p>
                    {(state.room.isQuick ? !state.isSpectator : host) && (
                        <button type="button" disabled={busy} onClick={() => void onReturnToLobby()}
                            className="rounded-lg bg-[#e5be78] px-5 py-2 font-bold text-[#17241d] transition hover:bg-[#f5d99c] disabled:opacity-40">
                            {state.room.isQuick ? "Нова бърза игра" : "Играй отново"}
                        </button>
                    )}
                </footer>
            ) : nextDealSeconds !== null && <NextDealBar seconds={nextDealSeconds} />}
        </section>
    );
}
