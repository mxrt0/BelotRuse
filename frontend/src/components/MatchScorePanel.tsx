import type { RoomSyncSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";

const symbols: Record<string, string> = {
    Clubs: "♣", Diamonds: "♦", Hearts: "♥", Spades: "♠", NoTrump: "NT", AllTrump: "AT"
};

export default function MatchScorePanel({ state }: { state: RoomSyncSnapshot }) {
    const bid = state.bidding;
    const us = state.yourSeat === "North" || state.yourSeat === "South";
    const score = state.matchScore;
    const contract = bid?.contract ?? bid?.highestBid;
    const multiplier = bid?.contractMultiplier ?? 1;
    const owner = multiplier === 4 ? bid?.recontraSeat : multiplier === 2 ? bid?.contraSeat
        : bid?.contractOwnerSeat ?? bid?.highestBidderSeat;
    const name = (seat: string | null | undefined) => state.room.players.find(p => p.seat === seat)?.displayName ?? "—";

    return (
        <section aria-label="Match score and contract" className="overflow-hidden rounded-md border border-[#a2b8b0]/70 bg-[#17313d]/95 text-[#f0f4ee] shadow-lg backdrop-blur-sm">
            <dl className="grid grid-cols-2 py-2 text-center text-xs">
                <div><dt className="uppercase text-[#c4d3d8]">Us</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{(us ? score?.northSouthScore : score?.westEastScore) ?? 0}</dd></div>
                <div><dt className="uppercase text-[#c4d3d8]">Them</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{(us ? score?.westEastScore : score?.northSouthScore) ?? 0}</dd></div>
            </dl>
            {contract ? <>
                <div className="flex items-center justify-between gap-2 bg-[#e5be78] px-2 py-1 text-[#17241d]" title={`${multiplier > 1 ? `${multiplier}× ` : ""}${contract} · ${name(owner)}`}>
                    <span aria-label={`${multiplier > 1 ? `${multiplier} times ` : ""}${contract}`} className="flex shrink-0 items-center gap-1 text-lg font-black leading-none">{multiplier > 1 && <span className="text-sm">{multiplier}×</span>}{["Clubs", "Diamonds", "Hearts", "Spades"].includes(contract) ? <SuitIcon suit={contract} className="h-4 w-4" /> : symbols[contract]}</span>
                    <span className="truncate text-xs font-semibold">{name(owner)}</span>
                </div>
            </> : <p className="border-t border-white/10 py-1 text-center text-[10px] text-slate-300">{state.game?.phase === "Cutting" ? "Cutting" : "Bidding"}</p>}
            {!!score?.pendingHangingPoints && <p className="border-t border-white/10 px-2 py-1 text-[10px] text-amber-200">Hanging: {score.pendingHangingPoints}</p>}
        </section>
    );
}
