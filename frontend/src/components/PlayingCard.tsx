import type { MouseEventHandler } from "react";

import type { CardDto } from "../types/game";
import SuitIcon from "./SuitIcon";
import { cardRankLabels, gameNames } from "../services/localization";

interface PlayingCardProps {
    card: CardDto;
    onClick?: MouseEventHandler<HTMLButtonElement>;
    playable?: boolean;
    small?: boolean;
    disabled?: boolean;
    selected?: boolean;
}

export default function PlayingCard({
    card,
    onClick,
    playable = false,
    small = false,
    disabled = false,
    selected = false
}: PlayingCardProps) {
    const red = card.suit === "Hearts" ||
                card.suit === "Diamonds";

    const canClick = !!onClick && playable && !disabled;
    const unavailable = !!onClick && !playable;

    const classes = [
        "relative block shrink-0 overflow-hidden",
        "rounded-xl border-2 border-stone-300 p-0",
        "font-bold select-none",
        "transition-[translate,background-color,color,box-shadow] duration-150 motion-reduce:transition-none",
        small
            ? "h-[76px] w-[53px] sm:h-[91px] sm:w-[63px]"
            : "h-[102px] w-[68px] sm:h-[135px] sm:w-[92px]",
        unavailable ? "bg-[#c1c1be] text-[#53565a]" : red ? "text-[#be2940]" : "text-[#192333]",
        playable
            ? "bg-[#fffdf5] shadow-[0_3px_10px_#0006,0_0_13px_#fff8]"
            : "shadow-lg shadow-black/30",
        !unavailable && !playable ? "bg-[#fff9eb]" : "",
        canClick
            ? "cursor-pointer touch-manipulation focus-visible:outline-white [@media(hover:hover)]:hover:-translate-y-3 [@media(hover:hover)]:hover:shadow-[0_5px_14px_#0006,0_0_18px_#fffa]"
            : "",
        selected ? "border-amber-400 bg-amber-100!" : "",
        unavailable ? "cursor-not-allowed" : ""
    ].join(" ");

    const index = <>
        <span className={`flex w-full items-center justify-center font-sans font-bold leading-none tabular-nums ${small ? "h-3.5 text-sm" : "h-5 text-xl sm:h-6 sm:text-2xl"}`}>{cardRankLabels[card.rank] ?? card.rank}</span>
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
            <div role="img" aria-label={`${gameNames[card.rank]} ${gameNames[card.suit]}`} className={classes}>
                {content}
            </div>
        );
    }

    return (
        <button
            type="button"
            disabled={!canClick}
            onClick={onClick}
            aria-pressed={selected || undefined}
            aria-label={`${gameNames[card.rank]} ${gameNames[card.suit]}`}
            className={classes}
        >
            {content}
        </button>
    );
}
