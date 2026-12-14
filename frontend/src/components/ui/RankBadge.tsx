import { rankFor } from "../../services/ranks";
import type { RankId } from "../../services/ranks";

const tiers: Record<RankId, string> = {
    novice: "bg-[#56645d] text-[#e9eee9] ring-[#8a9a91]/50",
    player: "bg-[#2f7a55] text-[#eafff3] ring-[#6fd3a0]/50",
    belotist: "bg-[#2b6c8f] text-[#e8f6ff] ring-[#79c4ec]/50",
    master: "bg-[#c99a45] text-[#21170a] ring-[#f3d79b]/70",
    grandmaster: "bg-gradient-to-br from-[#e9c77e] via-[#d2846a] to-[#9f5bb0] text-white ring-[#ffe0a8]/70"
};

/** A rank as a small round letter (on a seat) or a pill with the name (in lists). */
export default function RankBadge({ rating, variant = "pill", className = "" }: {
    rating: number; variant?: "pip" | "pill"; className?: string;
}) {
    const rank = rankFor(rating);
    const label = `${rank.name} · ${rating}`;
    if (variant === "pip") {
        return <span role="img" aria-label={label} title={label}
            className={`grid size-5 place-items-center rounded-full text-[10px] font-bold leading-none shadow-sm ring-1 sm:size-6 sm:text-xs ${tiers[rank.id]} ${className}`}>
            {rank.letter}
        </span>;
    }
    return <span title={label}
        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ring-1 ${tiers[rank.id]} ${className}`}>
        {rank.name}
    </span>;
}
