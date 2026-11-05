import type { ReactNode } from "react";
import type { RoomSyncSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";

const contracts: Record<string, { symbol: string; label: string }> = {
    Clubs: { symbol: "♣", label: "Clubs" },
    Diamonds: { symbol: "♦", label: "Diamonds" },
    Hearts: { symbol: "♥", label: "Hearts" },
    Spades: { symbol: "♠", label: "Spades" },
    NoTrump: { symbol: "NT", label: "No trump" },
    AllTrump: { symbol: "AT", label: "All trump" }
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

export default function DealResultsPanel({ state, busy, onNextDeal }: {
    state: RoomSyncSnapshot;
    busy: boolean;
    onNextDeal: () => Promise<void>;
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
    const outcome = ["Made", "Failed", "Hanging"][deal.outcome];
    const hangingAward = teams.map(team => deal.winningTeam === team ? deal.hangingPointsAwarded : 0);
    const result = teams.map((team, index) => deltas[team] + hangingAward[index]);


    return (
        <section aria-labelledby="deal-results-title" className="overflow-hidden rounded-2xl border border-[#e5be78]/60 bg-[#101e19] shadow-[0_16px_55px_rgba(0,0,0,0.3)]">
            <header className="relative overflow-hidden border-b border-[#e5be78]/20 bg-[radial-gradient(ellipse_at_top,#294b38,transparent_80%)] px-5 py-7 text-center sm:py-9">
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#9dbbac]">{winner ? "Match complete" : "Deal complete"}</p>
                <h2 id="deal-results-title" className="mt-3 flex flex-wrap items-center justify-center gap-3 text-2xl font-semibold sm:text-3xl">
                    <span aria-hidden="true" className={`flex h-9 items-center justify-center text-3xl leading-none ${state.bidding?.contract === "Hearts" || state.bidding?.contract === "Diamonds" ? "text-rose-300" : "text-[#f6f4eb]"}`}>{["Clubs", "Diamonds", "Hearts", "Spades"].includes(state.bidding?.contract ?? "") ? <SuitIcon suit={state.bidding!.contract!} className="h-9 w-9" /> : contract?.symbol}</span>
                    {contract?.label ?? "Deal results"}
                    <span className="text-base font-normal text-[#b4cbbd]">({deal.contractTeam === us ? "Us" : "Them"})</span>
                    {deal.contractMultiplier > 1 && <span className="rounded-full border border-[#e5be78]/35 bg-[#e5be78]/10 px-3 py-1 text-sm text-[#e5be78]">×{deal.contractMultiplier} · {deal.contractMultiplier === 4 ? "Recontra" : "Contra"}</span>}
                </h2>
                {deal.isCapot && <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-[#e5be78]">Capot · All eight tricks</p>}
            </header>

            <table className="w-full table-fixed text-sm text-[#d6e5d9]">
                <caption className="sr-only">Deal scoring breakdown, your team compared with opponents</caption>
                <thead>
                    <tr className="text-[#e5be78]">
                        <th className="w-[44%] px-4 py-4 text-left text-[10px] font-semibold uppercase tracking-widest text-[#9dbbac] sm:px-6">Score breakdown</th>
                        <th scope="col" className="py-4 text-xl font-medium uppercase tracking-wide">Us</th>
                        <th scope="col" className="py-4 text-xl font-medium uppercase tracking-wide">Them</th>
                    </tr>
                </thead>
                <tbody>
                    {complete && <>
                        <Row label="Belotes" values={teams.map(t => breakdown[t]!.belotePoints)} />
                        <Row label="Announcements" note="Awarded combinations" values={teams.map(t => breakdown[t]!.announcementPoints)} />
                        <Row label="From tricks" note={state.bidding?.contract === "NoTrump" ? "Card points doubled for No Trump" : undefined} values={teams.map(t => breakdown[t]!.cardPoints)} />
                        <Row label="Last trick" values={teams.map(t => breakdown[t]!.lastTrickPoints)} />
                        {breakdown.some(b => b!.fourAcesPoints > 0) && <Row label="Four aces" values={teams.map(t => breakdown[t]!.fourAcesPoints)} />}
                        {deal.isCapot && <Row label="Capot bonus" values={teams.map(t => breakdown[t]!.capotPoints)} />}
                    </>}
                    <Row label="Total points" note="Before rounding and allocation" values={teams.map(t => raw[t])} emphasis />
                    <Row label="Contract outcome" values={teams.map(t => t === deal.contractTeam
                        ? <span className={deal.outcome === 0 ? "text-emerald-300" : "text-amber-300"}>{outcome}</span>
                        : deal.outcome === 1 ? "Defended" : "—")} />
                    {penalties.some(p => p > 0) && <Row label="Kertik penalty" note="Included in the result below" values={teams.map(t => penalties[t] ? `−${penalties[t]}` : "0")} />}
                    {deal.hangingPointsAwarded > 0 && <Row label="Hanging points won" values={hangingAward.map(signed)} />}
                    <tr className="bg-[#e5be78] text-[#17241d]">
                        <th scope="row" className="px-4 py-5 text-left text-sm font-bold uppercase tracking-wider sm:px-6">Result</th>
                        {result.map((value, index) => <td key={index} className="py-5 text-center text-3xl font-bold tabular-nums">{signed(value)}</td>)}
                    </tr>
                </tbody>
            </table>

            <footer className="space-y-4 border-t border-[#e5be78]/15 px-5 py-5 text-center sm:px-6">
                {deal.hangingPointsAdded > 0 && <p className="text-sm text-amber-200">{deal.hangingPointsAdded} hanging points carry forward to the next decisive deal.</p>}
                {winner ? <p role="status" className="text-lg font-semibold text-[#e5be78]">{wonMatch ? "Your team wins the match!" : "Your opponents win the match."}</p> : <>
                    <p className="text-xs leading-5 text-[#9dbbac]">{host ? "Review the result, then start the next deal when everyone is ready." : "Waiting for the host to start the next deal."}</p>
                    <button type="button" disabled={!host || busy} onClick={() => void onNextDeal()} className="w-full cursor-pointer rounded-xl bg-[#e5be78] px-6 py-3.5 font-bold text-[#17241d] transition hover:bg-[#f5d99c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5be78] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:min-w-56">{busy ? "Please wait…" : host ? "Start next deal" : "Waiting for host"}</button>
                </>}
            </footer>
        </section>
    );
}
