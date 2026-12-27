import type { RoomSyncSnapshot } from "../types/game";
import SuitIcon from "./SuitIcon";
import { isSuitContract } from "../services/callouts";
import { gameNames } from "../services/localization";
import { teamLabels } from "../services/teams";
import { t } from "../services/i18n";

const symbols: Record<string, string> = {
    NoTrump: t("БК"), AllTrump: t("ВК")
};

export default function MatchScorePanel({ state, beforeDealResult }: {
    state: RoomSyncSnapshot;
    beforeDealResult: boolean;
}) {
    const bid = state.bidding;
    const us = state.yourSeat === "North" || state.yourSeat === "South";
    const [ours, theirs] = teamLabels(state.isSpectator);
    const score = state.matchScore;
    const deal = beforeDealResult ? state.lastDealScore : null;
    const northSouth = (score?.northSouthScore ?? 0) - (deal?.northSouthDelta ?? 0) -
        (deal?.winningTeam === 0 ? deal.hangingPointsAwarded : 0);
    const westEast = (score?.westEastScore ?? 0) - (deal?.westEastDelta ?? 0) -
        (deal?.winningTeam === 1 ? deal.hangingPointsAwarded : 0);
    const hangingPoints = (score?.pendingHangingPoints ?? 0) -
        (deal?.hangingPointsAdded ?? 0) + (deal?.hangingPointsAwarded ?? 0);
    const contract = bid?.contract ?? bid?.highestBid;
    const multiplier = bid?.contractMultiplier ?? 1;
    const owner = multiplier === 4 ? bid?.recontraSeat : multiplier === 2 ? bid?.contraSeat
        : bid?.contractOwnerSeat ?? bid?.highestBidderSeat;
    const name = (seat: string | null | undefined) => state.room.players.find(p => p.seat === seat)?.displayName ?? "—";

    return (
        <section aria-label={t("Резултат и договор")} className="overflow-hidden rounded-md border border-[#a2b8b0]/70 bg-[#17313d]/95 text-ink shadow-lg backdrop-blur-sm">
            <dl className="grid grid-cols-2 py-1.5 text-center text-xs font-semibold sm:py-2 sm:text-sm">
                <div><dt className="uppercase text-[#c4d3d8]">{ours}</dt><dd className="text-xl tabular-nums sm:text-2xl">{us ? northSouth : westEast}</dd></div>
                <div><dt className="uppercase text-[#c4d3d8]">{theirs}</dt><dd className="text-xl tabular-nums sm:text-2xl">{us ? westEast : northSouth}</dd></div>
            </dl>
            {contract ? <>
                <div className="flex items-center justify-between gap-2 bg-gold-500 px-2 py-1 text-felt-950" title={`${multiplier > 1 ? `${multiplier}× ` : ""}${gameNames[contract]} · ${name(owner)}`}>
                    <span aria-label={`${multiplier > 1 ? t("{multiplier} пъти ", { multiplier }) : ""}${gameNames[contract]}`} className="flex shrink-0 items-center gap-1 text-lg font-black leading-none">{multiplier > 1 && <span className="text-sm">{multiplier}×</span>}{isSuitContract(contract) ? <SuitIcon suit={contract} colored className="size-4" /> : symbols[contract]}</span>
                    <span className="truncate text-xs font-semibold">{name(owner)}</span>
                </div>
            </> : null}
            {hangingPoints > 0 && <p className="border-t border-white/10 px-2 py-1 text-[10px] text-amber-200">{t("Висящи точки: {hangingPoints}", { hangingPoints })}</p>}
        </section>
    );
}
