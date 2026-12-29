import type { ReactNode } from "react";
import { cardRankLabels, gameNames } from "../services/localization";
import type { DealAnnouncement, RoomSyncSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";
import { teamLabels } from "../services/teams";
import MatchEnd from "./ui/MatchEnd";
import { t } from "../services/i18n";

const suits = ["Clubs", "Diamonds", "Hearts", "Spades"];
const outcomes = [t("Изкарана"), t("Вътре"), t("Виси")];

function ResultSuit({ suit }: { suit: string }) {
    return (
        <span role="img" aria-label={gameNames[suit]} className="inline-flex shrink-0 rounded-full bg-paper p-0.5">
            <SuitIcon suit={suit} colored className="size-3 sm:size-4" />
        </span>
    );
}

export function Announcement({ cards, points, isCanceled = false }: Pick<DealAnnouncement, "cards" | "points"> & { isCanceled?: boolean }) {
    const suit = cards[0].suit;
    const sameSuit = cards.every(card => card.suit === suit);
    const ranks = sameSuit
        ? [...cards].reverse().map(card => cardRankLabels[card.rank]).join(" ")
        : `${cards.length}x ${cardRankLabels[cards[0].rank]}`;

    return (
        <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 leading-tight">
            {sameSuit && <ResultSuit suit={suit} />}
            <span className={`whitespace-nowrap font-semibold ${isCanceled ? "line-through decoration-red-500 decoration-2" : ""}`}>
                {ranks}
            </span>
            {isCanceled ? <span className="sr-only">{t("Отменено")}</span> : <span className="text-gold-500">+{points}</span>}
        </span>
    );
}

function Row({ label, values }: { label: string; values: readonly ReactNode[] }) {
    return (
        <tr className="border-t border-gold-500/30">
            <th scope="row" className="px-2.5 py-2 text-left font-medium uppercase sm:px-4">
                {label}
            </th>
            {values.map((value, index) => (
                <td key={index} className="px-1 py-2 text-center tabular-nums sm:px-2">{value}</td>
            ))}
        </tr>
    );
}

export default function DealResultsPanel({ state, busy, onReturnToLobby, onRematch, onQuickAgain, nextDealSeconds, fresh }: {
    state: RoomSyncSnapshot;
    busy: boolean;
    onReturnToLobby: () => Promise<void>;
    onRematch: () => Promise<void>;
    onQuickAgain: (cup: boolean) => Promise<void>;
    nextDealSeconds: number | null;
    fresh: boolean;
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
                        <span className="text-gold-500">+{points}</span>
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

    const results = (
        <section aria-labelledby="deal-results-title" className="overflow-hidden rounded-xl border border-gold-500/80 bg-[#0c211b]/95 shadow-2xl">
            <h2 id="deal-results-title" className="flex items-center justify-center gap-2 px-2 pb-1 pt-3 text-center text-base font-semibold uppercase sm:pt-4 sm:text-xl">
                {contract && suits.includes(contract) && (
                    <span className="rounded-full bg-paper p-1">
                        <SuitIcon suit={contract} colored className="size-5 sm:size-6" />
                    </span>
                )}
                {deal.contractMultiplier > 1 && <span className="text-gold-500">{deal.contractMultiplier}×</span>}
                {contract ? gameNames[contract] : t("Раздаване")} ({labels[deal.contractTeam === us ? 0 : 1]})
            </h2>

            <table className="w-full table-fixed text-[clamp(0.72rem,3.2vw,0.875rem)] text-ink sm:text-base">
                <thead>
                    <tr className="text-gold-500">
                        <th className="w-[34%]"><span className="sr-only">{t("Точки")}</span></th>
                        <th scope="col" className="w-[33%] py-1.5 text-base font-semibold uppercase sm:text-lg">{labels[0]}</th>
                        <th scope="col" className="w-[33%] py-1.5 text-base font-semibold uppercase sm:text-lg">{labels[1]}</th>
                    </tr>
                </thead>
                <tbody>
                    {complete && <>
                        <Row label={t("Белоти")} values={teams.map(belotes)} />
                        <Row label={t("Обявяване")} values={teams.map(announcements)} />
                        <Row label={t("От ръцете")} values={teams.map(team => {
                            const score = breakdown[team]!;
                            return score.cardPoints + score.lastTrickPoints + score.capotPoints;
                        })} />
                    </>}
                    <Row label={t("Сбор")} values={teams.map(team => raw[team])} />
                    <Row label={t("Изход##deal")} values={teams.map(team => team === deal.contractTeam && (
                        <span className="whitespace-nowrap">{outcomes[deal.outcome]}{deal.isCapot && t(" · Капо")}</span>
                    ))} />
                    {penalties.some(Boolean) && <Row label={t("Кертик")} values={teams.map(team => penalties[team] ? `−${penalties[team]}` : "0")} />}
                    {(deal.hangingPointsAwarded > 0 || deal.hangingPointsAdded > 0) && (
                        <Row label={t("Висящи")} values={teams.map(team => {
                            if (deal.hangingPointsAdded && team === deal.contractTeam) return deal.hangingPointsAdded;
                            if (deal.hangingPointsAwarded && team === deal.winningTeam) return `+${deal.hangingPointsAwarded}`;
                            return "";
                        })} />
                    )}
                    <tr className="bg-gold-500 font-bold text-felt-950">
                        <th scope="row" className="px-2.5 py-2.5 text-left uppercase sm:px-4">{t("Резултат")}</th>
                        {teams.map(team => (
                            <td key={team} className="py-2 text-center text-lg tabular-nums sm:text-xl">
                                {deltas[team] + (deal.winningTeam === team ? deal.hangingPointsAwarded : 0)}
                            </td>
                        ))}
                    </tr>
                </tbody>
            </table>

            {!winner && nextDealSeconds !== null && (
                <p className="px-2 py-2.5 text-center text-sm text-ink">
                    {nextDealSeconds > 0 ? t("Следващо раздаване след {nextDealSeconds} сек.", { nextDealSeconds }) : t("Следващо раздаване…")}
                </p>
            )}
        </section>
    );
    if (!winner) return results;

    const totals = [state.matchScore!.northSouthScore, state.matchScore!.westEastScore];
    const mine = state.yourSeat === "North" || state.yourSeat === "South" ? ["South", "North"] : ["West", "East"];
    const seated = (own: boolean) => state.room.players.filter(player => mine.includes(player.seat) === own)
        .sort((a, b) => Number(b.seat === state.yourSeat) - Number(a.seat === state.yourSeat))
        .map(player => ({ ...player, name: player.displayName, blocked: state.mutedSeats?.includes(player.seat) }));
    return <MatchEnd fresh={fresh} won={!state.isSpectator && wonMatch}
        title={state.isSpectator ? t("Печелят {labels}", { labels: labels[wonMatch ? 0 : 1] }) : wonMatch ? t("Победа!") : t("Загуба")}
        teams={teams.map((team, index) => ({ label: labels[index], score: totals[team], won: wonMatch === (index === 0), players: seated(index === 0) }))}
        mySeat={state.isSpectator ? null : state.yourSeat} ended={{ game: "belote", scores: totals, endedAt: state.game!.serverTimeUtc }}
        rated={!state.room.players.some(player => player.isBot)} isQuick={state.room.isQuick} cupId={state.room.cupId}
        rematch={state.rematch} disabled={busy} onRematch={onRematch} onQuickAgain={onQuickAgain} onLobby={onReturnToLobby}>
        <details className="mt-3 rounded-2xl border border-white/10 bg-felt-900/90 px-3 sm:px-5">
            <summary className="flex min-h-12 cursor-pointer items-center justify-center text-sm font-semibold text-gold-400">{t("Последно раздаване")}</summary>
            <div className="pb-4">{results}</div>
        </details>
    </MatchEnd>;
}
