import type { ReactNode } from "react";
import { LogoMark } from "./Brand";
import { moreNav, rulesNav, siteNav } from "../../services/siteNav";
import type { GameSection, MoreSection, Section } from "../../services/siteNav";

const stroke = (path: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{path}</svg>;

const rows: Record<Exclude<Section, GameSection> | MoreSection, { icon: ReactNode; hint: string; tint: string }> = {
    tables: { hint: "Седни на отворена маса", tint: "bg-emerald-400/12 text-emerald-300", icon: stroke(<><ellipse cx="12" cy="10" rx="9" ry="5" /><path d="M7 14.5 5.5 20M17 14.5l1.5 5.5" /></>) },
    cups: { hint: "Безплатни, всяка седмица", tint: "bg-gold-500/14 text-gold-400", icon: stroke(<><path d="M7 4h10v5a5 5 0 0 1-10 0ZM12 14v4M8.5 20h7" /><path d="M7 6H4c0 3 1.2 4.6 3.4 5M17 6h3c0 3-1.2 4.6-3.4 5" /></>) },
    friends: { hint: "Съобщения и покани", tint: "bg-sky-400/12 text-sky-300", icon: stroke(<><circle cx="9" cy="8" r="3.5" /><path d="M3 19c.4-3.6 2.7-5.5 6-5.5s5.600 1.900 6 5.500M15.500 4.900a3.500 3.500 0 0 1 0 6.200M17.500 14c2 .700 3.200 2.300 3.500 5" /></>) },
    leaderboard: { hint: "Най-добрите играчи", tint: "bg-violet-400/14 text-violet-300", icon: stroke(<path d="M4 20v-7h5v7M9 20V5h6v15M15 20v-10h5v10M3 20h18" />) },
    leagues: { hint: "Сезон с твоята група", tint: "bg-teal-400/12 text-teal-300", icon: stroke(<><path d="M12 3 5 5.500v5.500c0 4.500 2.800 7.900 7 10 4.200-2.100 7-5.500 7-10V5.500Z" /><path d="m9 11.500 2.200 2.200L15 9.800" /></>) },
    premium: { hint: "Още теми и емотикони", tint: "bg-gold-500 text-felt-950", icon: stroke(<path d="M4 8l4 4 4-7 4 7 4-4-1.500 10h-13Z" />) }
};

// Each game's tile: its colour and the two cards fanned on it.
const tiles: Record<GameSection, { tile: string; cards: [string, string] }> = {
    belote: { tile: "from-emerald-500/30 to-emerald-900/25 border-emerald-400/25", cards: ["J♣", "J♠"] },
    poker: { tile: "from-[#c4694f]/35 to-[#4a2219]/30 border-[#d98b73]/30", cards: ["A♥", "A♠"] },
    santase: { tile: "from-teal-400/30 to-cyan-900/30 border-teal-300/25", cards: ["K♥", "Q♥"] }
};

function MiniCard({ card, className }: { card: string; className: string }) {
    const red = card[1] === "♥";
    return <span className={`absolute grid h-11 w-8 place-items-center rounded-[5px] border border-black/10 bg-[#fdf9ee] leading-none shadow-[0_4px_10px_#0007] ${red ? "text-[#be2940]" : "text-[#1a2433]"} ${className}`}>
        <span className="grid justify-items-center text-sm font-bold">{card[0]}<span className="mt-0.5 text-base">{card[1]}{"\uFE0E"}</span></span>
    </span>;
}

/** The phone menu: the three games as tiles, the other sections as rows with icons, then the rules. */
export default function SiteMenu({ active, accounts, requests, onNavigate }: {
    active?: Section;
    accounts: boolean;
    /** Friend requests and unread messages. */
    requests: number;
    onNavigate: () => void;
}) {
    const visible = siteNav.filter(item => accounts || !item.accounts);
    const row = (id: keyof typeof rows, label: string, hash: string) => {
        const { icon, hint, tint } = rows[id];
        return <li key={id}>
            <a href={hash} onClick={onNavigate} aria-current={id === active ? "page" : undefined}
                className={`group flex min-h-14 items-center gap-3 rounded-2xl px-2.5 py-1.5 transition hover:bg-white/[0.05] active:scale-[0.985] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400 aria-[current=page]:bg-white/[0.07] ${id === "premium" ? "border border-gold-500/25 bg-gradient-to-r from-gold-500/14 to-transparent" : ""}`}>
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tint}`}>{icon}</span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-5 text-ink group-aria-[current=page]:text-gold-400">{label}</span>
                    <span className="block truncate text-xs text-muted">{hint}</span>
                </span>
                {id === "friends" && requests > 0
                    ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold-500 px-1.5 text-xs font-bold tabular-nums text-felt-950">{requests}</span>
                    : <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 text-white/25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m8 5 5 5-5 5" /></svg>}
            </a>
        </li>;
    };

    return <nav aria-label="Раздели на сайта" className="relative isolate flex min-h-full flex-col">
        <LogoMark mono className="pointer-events-none absolute -bottom-10 -right-10 -z-10 size-64 text-white/[0.045]" />
        <ul className="grid grid-cols-3 gap-2">
            {visible.filter(item => item.id in tiles).map(item => {
                const { tile, cards } = tiles[item.id as GameSection];
                return <li key={item.id}>
                    <a href={item.hash} onClick={onNavigate} aria-current={item.id === active ? "page" : undefined}
                        className={`flex h-28 flex-col items-center justify-end overflow-hidden rounded-2xl border bg-gradient-to-b pb-2.5 text-sm font-bold text-ink shadow-[inset_0_1px_0_#ffffff1f,0_8px_18px_#0005] transition active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 aria-[current=page]:border-gold-500 aria-[current=page]:text-gold-400 ${tile}`}>
                        <span aria-hidden="true" className="relative mb-2.5 h-14 w-full">
                            <MiniCard card={cards[0]} className="left-1/2 top-2 -translate-x-[88%] -rotate-12" />
                            <MiniCard card={cards[1]} className="left-1/2 top-2 -translate-x-[12%] rotate-12" />
                        </span>
                        {item.label}
                    </a>
                </li>;
            })}
        </ul>
        <ul className="mt-3 grid grid-cols-1 gap-0.5">
            {visible.filter(item => !(item.id in tiles)).map(item => row(item.id as keyof typeof rows, item.label, item.hash))}
            {accounts && moreNav.map(item => row(item.id, item.label, item.hash))}
        </ul>
        <h3 className="mb-2 mt-4 px-1 text-xs font-semibold text-muted">Правила</h3>
        <ul className="grid grid-cols-3 gap-2">
            {rulesNav.map(item => <li key={item.hash}>
                <a href={item.hash} onClick={onNavigate} aria-label={`Правила на ${item.of}`}
                    className="grid min-h-11 place-items-center rounded-full border border-white/10 text-[13px] font-medium text-soft transition hover:border-white/25 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400">{item.label}</a>
            </li>)}
        </ul>
    </nav>;
}
