import type { ReactNode } from "react";
import PlayingCard from "../PlayingCard";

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
            <dd className="mt-1 leading-relaxed text-[#d6e0d9]">{item.a}</dd>
        </div>)}
    </dl>;
}
