import type { CardDto } from "../types/game";

interface PlayingCardProps {
    card: CardDto;
    onClick?: () => void;
    disabled?: boolean;
    selected?: boolean;
    small?: boolean;
}

const rankSymbols: Record<string, string> = {
    Seven: "7",
    Eight: "8",
    Nine: "9",
    Ten: "10",
    Jack: "J",
    Queen: "Q",
    King: "K",
    Ace: "A"
};

const suitSymbols: Record<string, string> = {
    Clubs: "♣",
    Diamonds: "♦",
    Hearts: "♥",
    Spades: "♠"
};

export default function PlayingCard({
    card,
    onClick,
    disabled = false,
    selected = false,
    small = false
}: PlayingCardProps) {
    const red =
        card.suit === "Hearts" ||
        card.suit === "Diamonds";

    const className = [
        "relative flex shrink-0 flex-col justify-between",
        "rounded-lg border border-slate-200 bg-[#fffdf5]",
        "font-bold shadow-lg shadow-black/20 transition-all",
        small
            ? "h-17 w-12 p-1.5 sm:h-21 sm:w-14"
            : "h-24 w-16 p-2 sm:h-32 sm:w-22 sm:p-3",
        red ? "text-red-600" : "text-slate-900",
        selected ? "-translate-y-3 ring-2 ring-gold-500" : "",
        onClick && !disabled
            ? "cursor-pointer hover:-translate-y-2 hover:shadow-xl"
            : "",
        disabled && onClick
            ? "cursor-not-allowed opacity-65"
            : ""
    ].join(" ");

    const content = (
        <>
            <span className={small ? "text-base" : "text-xl"}>
                {rankSymbols[card.rank] ?? card.rank}
            </span>

            <span
                className={
                    small
                        ? "self-end text-xl"
                        : "self-end text-3xl"
                }
            >
                {suitSymbols[card.suit] ?? card.suit}
            </span>
        </>
    );

    if (onClick) {
        return (
            <button
                type="button"
                disabled={disabled}
                onClick={onClick}
                className={className}
                aria-label={`${card.rank} of ${card.suit}`}
                aria-pressed={selected}
            >
                {content}
            </button>
        );
    }

    return (
        <div className={className}>
            {content}
        </div>
    );
}