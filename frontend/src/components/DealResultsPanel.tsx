import type { ReactNode } from "react";
import type { RoomSyncSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";

const contracts: Record<string, { symbol: string; label: string }> = {
    Clubs: { symbol: "♣", label: "Спатия" },
    Diamonds: { symbol: "♦", label: "Каро" },
    Hearts: { symbol: "♥", label: "Купа" },
    Spades: { symbol: "♠", label: "Пика" },
    NoTrump: { symbol: "БК", label: "Без коз" },
    AllTrump: { symbol: "ВК", label: "Всичко коз" }
};

function signed(value: number) {
    return value > 0 ? `+${value}` : String(value);
}

function Row({ label, values, note, emphasis = false }: {
    label: string; values: readonly ReactNode[]; note?: string; emphasis?: boolean;
}) {
    return (
        <tr className={`border-t border-[#e5be78]/15 ${emphasis ? "bg-[#e5be78]/[0.06] font-semibold" : ""}`}>
            <th scope="row" className="px-4 py-3.5 text-left font-medium sm:px-6">
                {label}
                {note && <span className="mt-1 block text-[11px] font-normal leading-4 text-[#9dbbac]">{note}</span>}
            </th>
            {values.map((value, index) => (
                <td key={index} className="px-2 py-3.5 text-center text-base tabular-nums sm:text-xl">{value}</td>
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
    const them = us === 0 ? 1 : 0;
    const teams = [us, them] as const;
    const breakdown = [deal.northSouthBreakdown, deal.westEastBreakdown];
    const raw = [deal.northSouthRawPoints, deal.westEastRawPoints];
    const deltas = [deal.northSouthDelta, deal.westEastDelta];
    const penalties = [deal.northSouthKertikPenalty, deal.westEastKertikPenalty];
    const contract = contracts[state.bidding?.contract ?? ""];
    const host = state.room.players.some(p => p.seat === state.yourSeat && p.isHost);
    const winner = state.matchScore?.matchWinner;
    const wonMatch = winner === (us === 0 ? "NorthSouth" : "WestEast");
    const complete = breakdown.every(value => value != null);
    const outcome = ["Изкарана", "Вътре", "Виси"][deal.outcome];
    const hangingAward = teams.map(team => deal.winningTeam === team ? deal.hangingPointsAwarded : 0);
    const result = teams.map((team, index) => deltas[team] + hangingAward[index]);


    return (
        <section aria-labelledby="deal-results-title" className="overflow-hidden rounded-2xl border border-[#e5be78]/60 bg-[#101e19] shadow-[0_16px_55px_rgba(0,0,0,0.3)]">
            <header className="relative overflow-hidden border-b border-[#e5be78]/20 bg-[radial-gradient(ellipse_at_top,#294b38,transparent_80%)] px-5 py-7 text-center sm:py-9">
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#9dbbac]">{winner ? "Край на играта" : "Край на раздаването"}</p>
                <h2 id="deal-results-title" className="mt-3 flex flex-wrap items-center justify-center gap-3 text-2xl font-semibold sm:text-3xl">
                    <span aria-hidden="true" className={`flex h-9 items-center justify-center text-3xl leading-none ${state.bidding?.contract === "Hearts" || state.bidding?.contract === "Diamonds" ? "text-rose-300" : "text-[#f6f4eb]"}`}>{["Clubs", "Diamonds", "Hearts", "Spades"].includes(state.bidding?.contract ?? "") ? <SuitIcon suit={state.bidding!.contract!} className="h-9 w-9" /> : contract?.symbol}</span>
                    {contract?.label ?? "Резултат от раздаването"}
                    <span className="text-base font-normal text-[#b4cbbd]">({deal.contractTeam === us ? "Ние" : "Вие"})</span>
                    {deal.contractMultiplier > 1 && <span className="rounded-full border border-[#e5be78]/35 bg-[#e5be78]/10 px-3 py-1 text-sm text-[#e5be78]">×{deal.contractMultiplier} · {deal.contractMultiplier === 4 ? "Реконтра" : "Контра"}</span>}
                </h2>
                {deal.isCapot && <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-[#e5be78]">Капо</p>}
            </header>

            <table className="w-full table-fixed text-sm text-[#d6e5d9]">
                <caption className="sr-only">Точки на вашия отбор и противниците</caption>
                <thead>
                    <tr className="text-[#e5be78]">
                        <th className="w-[44%] px-4 py-4 text-left text-[10px] font-semibold uppercase tracking-widest text-[#9dbbac] sm:px-6">Точки</th>
                        <th scope="col" className="py-4 text-xl font-medium uppercase tracking-wide">Ние</th>
                        <th scope="col" className="py-4 text-xl font-medium uppercase tracking-wide">Вие</th>
                    </tr>
                </thead>
                <tbody>
                    {complete && <>
                        <Row label="Белоти" values={teams.map(t => breakdown[t]!.belotePoints)} />
                        <Row label="Обявявания" note="Зачетени комбинации" values={teams.map(t => breakdown[t]!.announcementPoints)} />
                        <Row label="От ръцете" note={state.bidding?.contract === "NoTrump" ? "Удвоени точки на без коз" : undefined} values={teams.map(t => breakdown[t]!.cardPoints)} />
                        <Row label="Последна ръка" values={teams.map(t => breakdown[t]!.lastTrickPoints)} />
                        {breakdown.some(b => b!.fourAcesPoints > 0) && <Row label="Четири аса" values={teams.map(t => breakdown[t]!.fourAcesPoints)} />}
                        {deal.isCapot && <Row label="Бонус за капо" values={teams.map(t => breakdown[t]!.capotPoints)} />}
                    </>}
                    <Row label="Сбор" note="Преди закръгляне и разпределяне" values={teams.map(t => raw[t])} emphasis />
                    <Row label="Изход" values={teams.map(t => t === deal.contractTeam
                        ? <span className={deal.outcome === 0 ? "text-emerald-300" : "text-amber-300"}>{outcome}</span>
                        : deal.outcome === 1 ? "Защитена" : "—")} />
                    {penalties.some(p => p > 0) && <Row label="Кертик" note="Включен в резултата" values={teams.map(t => penalties[t] ? `−${penalties[t]}` : "0")} />}
                    {deal.hangingPointsAwarded > 0 && <Row label="Спечелени висящи точки" values={hangingAward.map(signed)} />}
                    <tr className="bg-[#e5be78] text-[#17241d]">
                        <th scope="row" className="px-4 py-5 text-left text-sm font-bold uppercase tracking-wider sm:px-6">Резултат</th>
                        {result.map((value, index) => <td key={index} className="py-5 text-center text-3xl font-bold tabular-nums">{signed(value)}</td>)}
                    </tr>
                </tbody>
            </table>

            <footer className="space-y-4 border-t border-[#e5be78]/15 px-5 py-5 text-center sm:px-6">
                {deal.hangingPointsAdded > 0 && <p className="text-sm text-amber-200">{deal.hangingPointsAdded} висящи точки се прехвърлят към следващото решено раздаване.</p>}
                {winner ? <>
                    <p role="status" className="text-lg font-semibold text-[#e5be78]">{wonMatch ? "Вашият отбор печели!" : "Противниците печелят."}</p>
                    <button type="button" disabled={!host || busy}
                        onClick={() => void onReturnToLobby()}
                        className="w-full cursor-pointer rounded-xl bg-[#e5be78] px-6 py-3.5 font-bold text-[#17241d] transition hover:bg-[#f5d99c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5be78] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:min-w-56">
                        {busy ? "Изчакайте…" : host ? "Играй отново" : "Изчакване"}
                    </button>
                </> : nextDealSeconds !== null && (
                    <p className="text-sm text-[#f5d99c]">
                        {nextDealSeconds > 0 ? `Следващо раздаване след ${nextDealSeconds} сек.` : "Следващо раздаване…"}
                    </p>
                )}
            </footer>
        </section>
    );
}
