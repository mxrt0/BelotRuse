import type { CardDto } from "../../types/game";
import { cardRankLabels, gameNames } from "../../services/localization";
import SuitIcon from "../SuitIcon";

export default function PokerCard({ card, highlighted = false, muted = false }: {
    card: CardDto; highlighted?: boolean; muted?: boolean;
}) {
    const red = card.suit === "Hearts" || card.suit === "Diamonds";
    return <div role="img" aria-label={`${cardRankLabels[card.rank] ?? card.rank} ${gameNames[card.suit] ?? card.suit}${highlighted ? ", печеливша карта" : ""}`}
        className={`relative h-full w-full rounded-md border bg-[#fff9eb] shadow-md transition-[box-shadow,opacity] duration-300 ${red ? "text-[#be2940]" : "text-[#192333]"} ${highlighted ? "border-[#ffe197] ring-2 ring-[#ffe197] shadow-[0_0_15px_#edbc7380]" : "border-stone-300"} ${muted ? "opacity-45" : ""}`}>
        <span className="absolute left-[9%] top-[5%] flex flex-col items-center font-bold leading-none">
            <span className="text-[clamp(12px,3.5vw,19px)]">{cardRankLabels[card.rank] ?? card.rank}</span>
            <SuitIcon suit={card.suit} className="mt-0.5 size-2.5" />
        </span>
        <SuitIcon suit={card.suit} className="absolute bottom-[13%] right-[13%] h-[36%] w-[48%]" />
    </div>;
}
