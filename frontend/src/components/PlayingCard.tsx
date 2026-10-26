
import type { CardDto } from "../types/game";

interface PlayingCardProps {
    card: CardDto;
    onClick?: () => void;
    playable?: boolean;
    selected?: boolean;
    small?: boolean;
    disabled?: boolean;
}

const suits: Record<string, string> = {
    Clubs: "♣",
    Diamonds: "♦",
    Hearts: "♥",
    Spades: "♠"
};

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
        "relative flex shrink-0 flex-col justify-between",
        "rounded-xl border-2 bg-[#fff9eb] p-2",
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

    const content = (
        <>
            <div className="flex flex-col items-start leading-none">
                <span className={small ? "text-lg" : "text-2xl"}>
                    {ranks[card.rank] ?? card.rank}
                </span>
                <span className={small ? "text-base" : "text-xl"}>
                    {suits[card.suit] ?? card.suit}
                </span>
            </div>

            <span
                className={
                    "self-end leading-none " +
                    (small ? "text-2xl" : "text-4xl")
                }
            >
                {suits[card.suit] ?? card.suit}
            </span>
        </>
    );

    if (!onClick) {
        return (
            <div className={classes}>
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
