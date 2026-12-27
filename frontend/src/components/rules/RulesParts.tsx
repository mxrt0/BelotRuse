import type { ReactNode } from "react";
import PlayingCard from "../PlayingCard";
import PokerCard from "../poker/PokerCard";
import SuitIcon from "../SuitIcon";
import { t } from "../../services/i18n";

export function Fan({ cards, label }: { cards: { suit: string; rank: string }[]; label: string }) {
    return (
        <div role="group" aria-label={label} className="flex justify-center py-2">
            {cards.map((card, index) => (
                <div key={card.suit + card.rank} className={index ? "-ml-7 sm:-ml-8" : ""}
                    style={{ transform: `rotate(${(index - (cards.length - 1) / 2) * 6}deg)`, transformOrigin: "50% 120%" }}>
                    <PlayingCard card={card} small />
                </div>
            ))}
        </div>
    );
}

export function Fact({ value, label }: { value: ReactNode; label: string }) {
    return (
        <div className="rounded-xl border border-felt-700 bg-felt-900/70 px-4 py-3">
            <div className="text-2xl font-bold tabular-nums text-gold-400">{value}</div>
            <div className="text-xs text-muted">{label}</div>
        </div>
    );
}

export function Example({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="rounded-xl border-l-4 border-gold-500 bg-gold-500/10 px-4 py-3 text-sm">
            <p className="mb-1 font-semibold text-gold-400">{title}</p>
            <div className="text-slate-200">{children}</div>
        </div>
    );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
    return (
        <div className="overflow-x-auto rounded-xl border border-felt-700">
            <table className="w-full text-left text-sm">
                <thead className="bg-felt-900 text-xs uppercase tracking-wide text-muted">
                    <tr>{head.map(cell => <th key={cell} scope="col" className="px-4 py-2.5 font-semibold">{cell}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-felt-700">
                    {rows.map((row, index) => (
                        <tr key={index}>{row.map((cell, column) => (
                            <td key={column} className={`px-4 py-2.5 ${column === row.length - 1 ? "font-semibold tabular-nums text-gold-400" : ""}`}>{cell}</td>
                        ))}</tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function Prose({ children }: { children: ReactNode }) {
    return <div className="space-y-4 text-[15px] leading-relaxed text-slate-200 [&_strong]:font-semibold [&_strong]:text-white">{children}</div>;
}

/** A game's common questions, the last section of its rules page. */
export function Questions({ items }: { items: readonly { q: string; a: string }[] }) {
    return <dl className="space-y-5">
        {items.map(item => <div key={item.q}>
            <dt className="font-semibold text-white">{item.q}</dt>
            <dd className="mt-1 leading-relaxed text-soft">{item.a}</dd>
        </div>)}
    </dl>;
}

const trumpOrder = [["Jack", 20], ["Nine", 14], ["Ace", 11], ["Ten", 10], ["King", 4], ["Queen", 3], ["Eight", 0], ["Seven", 0]] as const;
const plainOrder = [["Ace", 11], ["Ten", 10], ["King", 4], ["Queen", 3], ["Jack", 2], ["Nine", 0], ["Eight", 0], ["Seven", 0]] as const;
const rankLabel: Record<string, string> = { Seven: "7", Eight: "8", Nine: "9", Ten: "10", Jack: "J", Queen: "Q", King: "K", Ace: "A" };

/** The eight cards of a suit from strongest to weakest, with their points. */
export function RankLadder({ title, trump = false, suit }: { title: string; trump?: boolean; suit: string }) {
    const order = trump ? trumpOrder : plainOrder;
    const red = suit === "Hearts" || suit === "Diamonds";
    return (
        <figure className="rounded-2xl border border-felt-700 bg-felt-900/70 p-4">
            <figcaption className="mb-3 flex items-center gap-2 text-sm font-semibold text-gold-400">
                <SuitIcon suit={suit} className={`size-4 ${red ? "text-[#e0687a]" : "text-slate-100"}`} />{title}
            </figcaption>
            <ol className="grid grid-cols-8 gap-1" aria-label={t("{title}: от най-силна към най-слаба", { title })}>
                {order.map(([rank, points]) => (
                    <li key={rank} className="flex flex-col items-center gap-1">
                        <span className={`grid h-11 w-full max-w-10 place-items-center rounded-md border border-stone-300 bg-paper text-base font-bold shadow-sm ${red ? "text-[#be2940]" : "text-[#192333]"}`}>
                            {rankLabel[rank]}
                        </span>
                        <span className={`text-xs tabular-nums ${points ? "font-semibold text-slate-100" : "text-muted"}`}>{points}</span>
                    </li>
                ))}
            </ol>
            <p className="mt-2 text-xs text-muted">{t("Отляво надясно: от най-силната към най-слабата карта. Отдолу са точките.")}</p>
        </figure>
    );
}

type Card = { rank: string; suit: string };
const c = (rank: string, suit: string): Card => ({ rank, suit });

// Strongest first, with an example five-card hand for each.
const handCards = {
    "Royal flush": [c("Ten", "Spades"), c("Jack", "Spades"), c("Queen", "Spades"), c("King", "Spades"), c("Ace", "Spades")],
    "Straight flush": [c("Five", "Hearts"), c("Six", "Hearts"), c("Seven", "Hearts"), c("Eight", "Hearts"), c("Nine", "Hearts")],
    "Four of a kind": [c("Queen", "Clubs"), c("Queen", "Diamonds"), c("Queen", "Hearts"), c("Queen", "Spades"), c("Three", "Clubs")],
    "Full house": [c("Ten", "Clubs"), c("Ten", "Hearts"), c("Ten", "Spades"), c("Four", "Diamonds"), c("Four", "Clubs")],
    "Flush": [c("Two", "Diamonds"), c("Six", "Diamonds"), c("Nine", "Diamonds"), c("Jack", "Diamonds"), c("King", "Diamonds")],
    "Straight": [c("Six", "Clubs"), c("Seven", "Hearts"), c("Eight", "Spades"), c("Nine", "Diamonds"), c("Ten", "Clubs")],
    "Three of a kind": [c("Eight", "Clubs"), c("Eight", "Hearts"), c("Eight", "Spades"), c("King", "Diamonds"), c("Two", "Clubs")],
    "Two pair": [c("Jack", "Clubs"), c("Jack", "Diamonds"), c("Five", "Hearts"), c("Five", "Spades"), c("Ace", "Clubs")],
    "Pair": [c("Ace", "Hearts"), c("Ace", "Spades"), c("Nine", "Clubs"), c("Six", "Diamonds"), c("Three", "Hearts")],
    "High card": [c("King", "Clubs"), c("Jack", "Hearts"), c("Eight", "Diamonds"), c("Five", "Spades"), c("Two", "Clubs")]
};
export type HandName = keyof typeof handCards;

export function CardRow({ cards, size = "small" }: { cards: Card[]; size?: "small" | "large" }) {
    return (
        <div className="flex gap-1" aria-hidden="true">
            {cards.map(card => (
                <div key={card.rank + card.suit} className={size === "small" ? "h-11 w-8" : "h-16 w-11 sm:h-20 sm:w-14"}>
                    <PokerCard card={card} />
                </div>
            ))}
        </div>
    );
}

/** A poker word that stays in English. */
export function Term({ children }: { children: ReactNode }) {
    return <span lang="en" className="rounded bg-gold-500/15 px-1.5 py-0.5 font-semibold text-gold-400">{children}</span>;
}

/** The poker hands, strongest first. */
export function HandList({ descriptions }: { descriptions: Record<HandName, string> }) {
    return (
        <ol className="divide-y divide-felt-700 overflow-hidden rounded-xl border border-felt-700">
            {(Object.keys(handCards) as HandName[]).map((name, index) => (
                <li key={name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-felt-900/40 px-4 py-3">
                    <span className="flex min-w-0 items-baseline gap-3">
                        <span className="w-5 shrink-0 text-xs tabular-nums text-muted">{index + 1}</span>
                        <span>
                            <span lang="en" className="block font-semibold text-white">{name}</span>
                            <span className="block text-sm text-muted">{descriptions[name]}</span>
                        </span>
                    </span>
                    <CardRow cards={handCards[name]} />
                </li>
            ))}
        </ol>
    );
}
