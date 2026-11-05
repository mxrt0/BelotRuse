
import type { CardDto } from "../types/game";
import SuitIcon from "./SuitIcon";

interface PlayingCardProps {
    card: CardDto;
    onClick?: () => void;
    playable?: boolean;
    selected?: boolean;
    small?: boolean;
    disabled?: boolean;
}

const ranks: Record<string, string> = {
    Seven: "7",
    Eight: "8",
    Nine: "9",
    Ten: "10",
    Jack: "J",
    Queen: "Q",
    King: "K",
    Ace: "A"
};

export default function PlayingCard({
    card,
    onClick,
    playable = false,
    selected = false,
    small = false,
    disabled = false
}: PlayingCardProps) {
    const red = card.suit === "Hearts" ||
                card.suit === "Diamonds";

    const canClick = !!onClick && playable && !disabled;

    const classes = [
        "relative block shrink-0 overflow-hidden",
        "rounded-xl border-2 bg-[#fff9eb] p-0",
        "font-bold shadow-lg shadow-black/30",
        "transition-all duration-150 select-none",
        small
            ? "h-[76px] w-[53px] sm:h-[91px] sm:w-[63px]"
            : "h-[112px] w-[75px] sm:h-[135px] sm:w-[92px]",
        red ? "text-[#be2940]" : "text-[#192333]",
        selected
            ? "-translate-y-4 border-amber-400 ring-4 ring-amber-400/30"
            : playable
              ? "border-emerald-400 shadow-emerald-400/20"
              : "border-stone-300",
        canClick
            ? "cursor-pointer hover:-translate-y-3 hover:shadow-xl hover:shadow-emerald-400/20"
            : "",
        onClick && !playable
            ? "cursor-not-allowed opacity-45 grayscale-[40%]"
            : "",
        disabled && playable ? "opacity-70" : ""
    ].join(" ");

    const index = <>
        <span className={`flex w-full items-center justify-center font-sans font-bold leading-none tabular-nums ${small ? "h-3.5 text-sm" : "h-5 text-xl sm:h-6 sm:text-2xl"}`}>{ranks[card.rank] ?? card.rank}</span>
        <SuitIcon suit={card.suit} className={small ? "h-2.5 w-2.5" : "h-3 w-3 sm:h-3.5 sm:w-3.5"} />
    </>;
    const corner = `absolute flex flex-col items-center gap-0.5 ${small ? "w-4" : "w-6 sm:w-7"}`;
    const content = <span aria-hidden="true" className="absolute inset-0 block">
        <span className={`${corner} ${small ? "left-1 top-1" : "left-1.5 top-1.5 sm:left-2 sm:top-2"}`}>{index}</span>
        <span className="absolute inset-0 flex items-center justify-center">
            <SuitIcon suit={card.suit} className={small ? "h-5 w-5" : "h-8 w-8 sm:h-10 sm:w-10"} />
        </span>
        <span className={`${corner} rotate-180 ${small ? "bottom-1 right-1" : "bottom-1.5 right-1.5 sm:bottom-2 sm:right-2"}`}>{index}</span>
    </span>;

    if (!onClick) {
        return (
            <div role="img" aria-label={`${card.rank} of ${card.suit}`} className={classes}>
                {content}
            </div>
        );
    }

    return (
        <button
            type="button"
            disabled={!canClick}
            onClick={onClick}
            aria-label={`${card.rank} of ${card.suit}`}
            aria-pressed={selected}
            className={classes}
        >
            {content}
        </button>
    );
}
