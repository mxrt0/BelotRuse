import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createHash, createLabels, gameNames, gameOf } from "../../services/siteNav";
import { createButton, PlusIcon } from "./topbarStyles";
import { LogoMark } from "./Brand";
import InstallRow from "../InstallHelp";
import { moreNav, rulesNav, siteNav } from "../../services/siteNav";
import type { GameSection, MoreSection, Section } from "../../services/siteNav";
import { t } from "../../services/i18n";

const stroke = (path: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{path}</svg>;

const rows: Record<Exclude<Section, GameSection> | MoreSection, { icon: ReactNode; tint: string }> = {
    tables: { tint: "bg-emerald-400/12 text-emerald-300", icon: stroke(<><ellipse cx="12" cy="10" rx="9" ry="5" /><path d="M7 14.5 5.5 20M17 14.5l1.5 5.5" /></>) },
    cups: { tint: "bg-gold-500/14 text-gold-400", icon: stroke(<><path d="M7 4h10v5a5 5 0 0 1-10 0ZM12 14v4M8.5 20h7" /><path d="M7 6H4c0 3 1.2 4.6 3.4 5M17 6h3c0 3-1.2 4.6-3.4 5" /></>) },
    friends: { tint: "bg-sky-400/12 text-sky-300", icon: stroke(<><circle cx="9" cy="8" r="3.5" /><path d="M3 19c.4-3.6 2.7-5.5 6-5.5s5.600 1.900 6 5.500M15.500 4.900a3.500 3.500 0 0 1 0 6.200M17.500 14c2 .700 3.200 2.300 3.500 5" /></>) },
    leaderboard: { tint: "bg-violet-400/14 text-violet-300", icon: stroke(<path d="M4 20v-7h5v7M9 20V5h6v15M15 20v-10h5v10M3 20h18" />) },
    leagues: { tint: "bg-teal-400/12 text-teal-300", icon: stroke(<><path d="M12 3 5 5.500v5.500c0 4.500 2.800 7.900 7 10 4.200-2.100 7-5.500 7-10V5.500Z" /><path d="m9 11.500 2.200 2.200L15 9.800" /></>) },
    premium: { tint: "bg-gold-500/14 text-gold-400", icon: stroke(<path d="M4 8l4 4 4-7 4 7 4-4-1.500 10h-13Z" />) }
};

// Each game's tile: its colour and the two cards fanned on it.
const tiles: Record<GameSection, { tile: string; cards: [string, string] }> = {
    belote: { tile: "from-emerald-500/30 to-emerald-900/25 border-emerald-400/25", cards: ["J♣", "J♠"] },
    poker: { tile: "from-[#c4694f]/35 to-[#4a2219]/30 border-[#d98b73]/30", cards: ["A♥", "A♠"] },
    santase: { tile: "from-teal-400/30 to-cyan-900/30 border-teal-300/25", cards: ["K♥", "Q♥"] }
};

function MiniCard({ card, className }: { card: string; className: string }) {
    const red = card[1] === "♥";
    return <span className={`absolute grid h-11 w-8 place-items-center rounded-[5px] border border-black/10 bg-paper leading-none shadow-[0_4px_10px_#0007] ${red ? "text-[#be2940]" : "text-[#1a2433]"} ${className}`}>
        <span className="grid justify-items-center text-sm font-bold">{card[0]}<span className="mt-0.5 text-base">{card[1]}{"\uFE0E"}</span></span>
    </span>;
}

const rowClass = "flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-[15px] font-semibold text-ink transition hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400";
const iconClass = "grid size-9 shrink-0 place-items-center rounded-[10px]";

function Chevron({ className = "" }: { className?: string }) {
    return <svg viewBox="0 0 20 20" aria-hidden="true" className={`mr-0.5 size-4 shrink-0 text-white/35 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m8 5 5 5-5 5" /></svg>;
}

/** "Правила" opens in place to one compact link per game. */
function RulesRow({ onNavigate }: { onNavigate: () => void }) {
    const [open, setOpen] = useState(false);
    const list = useRef<HTMLDivElement>(null);
    const id = useId();
    return <li>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className={`${rowClass} cursor-pointer`}>
            <span className={`${iconClass} bg-white/[0.07] text-soft`}>{stroke(<path d="M5 4.500h5.500A1.500 1.500 0 0 1 12 6v14a2 2 0 0 0-2-2H5ZM19 4.500h-5.500A1.500 1.500 0 0 0 12 6v14a2 2 0 0 1 2-2h5Z" />)}</span>
            <span className="flex-1">{t("Правила")}</span>
            <Chevron className={`transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
        </button>
        <div id={id} ref={list} onTransitionEnd={event => { if (open && event.target === list.current) list.current?.scrollIntoView({ block: "nearest" }); }}
            className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
            <ul className={`min-h-0 overflow-hidden transition-[visibility] duration-200 motion-reduce:transition-none ${open ? "visible" : "invisible"}`}>
                <li className="pl-[52px]">
                    <a href="#/belote/learn" onClick={onNavigate}
                        className="flex min-h-11 items-center rounded-xl px-1 text-sm font-medium text-gold-400 transition hover:text-gold-500 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400">{t("Урок по белот")}</a>
                </li>
                {rulesNav.map(item => <li key={item.hash} className="pl-[52px]">
                    <a href={item.hash} onClick={onNavigate} aria-label={t("Правила на {of}", { of: item.of })}
                        className="flex min-h-11 items-center rounded-xl px-1 text-sm font-medium text-soft transition hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400">{item.label}</a>
                </li>)}
            </ul>
        </div>
    </li>;
}

/** The menu's sticky action: the open game's own create button; elsewhere "Създай маса" asks which game first. */
export function MenuCreate({ active, onCreate, onNavigate }: {
    active?: Section;
    /** Set in a game's lobby, where the create form is on the same page. */
    onCreate?: () => void;
    onNavigate: () => void;
}) {
    const [open, setOpen] = useState(false);
    const id = useId();
    const game = gameOf(active);
    const wide = `flex w-full min-h-12 ${createButton}`;
    if (game) return onCreate
        ? <button type="button" onClick={onCreate} className={wide}><PlusIcon />{createLabels[game]}</button>
        : <a href={createHash(game)} onClick={onNavigate} className={wide}><PlusIcon />{createLabels[game]}</a>;
    return <>
        {open && <ul id={id} aria-label={t("Избери игра")} className="mb-2.5 grid grid-cols-3 gap-2">
            {(Object.keys(gameNames) as GameSection[]).map(id => <li key={id}>
                <a href={createHash(id)} onClick={onNavigate} aria-label={createLabels[id]}
                    className="grid min-h-11 place-items-center rounded-xl border border-gold-500/45 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400">{gameNames[id]}</a>
            </li>)}
        </ul>}
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className={wide}><PlusIcon />{t("Създай маса")}</button>
    </>;
}

/** The phone menu: the three games as tiles, then one compact row per section, with the rules folded into the last. */
export default function SiteMenu({ active, accounts, premium, requests, onNavigate }: {
    active?: Section;
    accounts: boolean;
    premium: boolean;
    /** Friend requests and unread messages. */
    requests: number;
    onNavigate: () => void;
}) {
    const visible = siteNav.filter(item => accounts || !item.accounts);
    const row = (id: keyof typeof rows, label: string, hash: string) => {
        const { icon, tint } = rows[id];
        return <li key={id}>
            <a href={hash} onClick={onNavigate} aria-current={id === active ? "page" : undefined}
                className={`${rowClass} aria-[current=page]:bg-emerald-400/[0.13] aria-[current=page]:shadow-[inset_3px_0_0_#34d399] ${id === "premium" ? "border border-gold-500/35 px-[7px]" : ""}`}>
                <span className={`${iconClass} ${tint}`}>{icon}</span>
                <span className={`min-w-0 flex-1 truncate ${id === "premium" ? "text-gold-400" : ""}`}>{label}</span>
                {id === "premium" && premium && <span className="rounded-md bg-gold-500/15 px-2 py-0.5 text-xs font-semibold text-gold-400">{t("Активен")}</span>}
                {id === "friends" && requests > 0
                    ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold-500 px-1.5 text-xs font-bold tabular-nums text-felt-950">{requests}<span className="sr-only"> {t("нови")}</span></span>
                    : <Chevron />}
            </a>
        </li>;
    };

    return <nav aria-label={t("Раздели на сайта")} className="relative isolate flex min-h-full flex-col">
        <span aria-hidden="true" className="pointer-events-none absolute -inset-3 -z-10 overflow-hidden"><LogoMark mono className="absolute -bottom-10 -right-10 size-56 text-white/[0.022]" /></span>
        <ul className="grid grid-cols-3 gap-2">
            {visible.filter(item => item.id in tiles).map(item => {
                const { tile, cards } = tiles[item.id as GameSection];
                return <li key={item.id}>
                    <a href={item.hash} onClick={onNavigate} aria-current={item.id === active ? "page" : undefined}
                        className={`flex h-[6.25rem] flex-col items-center justify-end overflow-hidden rounded-2xl border bg-gradient-to-b pb-2 text-sm font-bold text-ink shadow-[inset_0_1px_0_#ffffff1f,0_8px_18px_#0005] transition active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 aria-[current=page]:border-gold-500 aria-[current=page]:text-gold-400 ${tile}`}>
                        <span aria-hidden="true" className="relative mb-1.5 h-14 w-full">
                            <MiniCard card={cards[0]} className="left-1/2 top-2 -translate-x-[88%] -rotate-12" />
                            <MiniCard card={cards[1]} className="left-1/2 top-2 -translate-x-[12%] rotate-12" />
                        </span>
                        {item.label}
                    </a>
                </li>;
            })}
        </ul>
        <ul className="mt-2.5 grid grid-cols-1">
            {visible.filter(item => !(item.id in tiles)).map(item => row(item.id as keyof typeof rows, item.label, item.hash))}
            {accounts && moreNav.map(item => row(item.id, item.label, item.hash))}
            <RulesRow onNavigate={onNavigate} />
            <InstallRow className={rowClass} iconClass={iconClass} />
        </ul>
    </nav>;
}
