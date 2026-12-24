import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import PlayingCard from "./PlayingCard";
import CardBack from "./CardBack";
import PlayerAvatar from "./PlayerAvatar";
import SiteFooter from "./ui/SiteFooter";
import SiteTopbar from "./ui/SiteTopbar";
import { useAccount } from "../services/account";
import CupBanner from "./CupBanner";
import DailyChallenge from "./DailyChallenge";
import ProfileNote from "./ProfileNote";
import { createHash, gameNames } from "../services/siteNav";
import type { GameSection } from "../services/siteNav";
import { findRoom } from "../services/roomLookup";
import { tableHash } from "../services/invite";

const jacks = ["Clubs", "Diamonds", "Hearts", "Spades"].map(suit => ({ suit, rank: "Jack" }));

function PokerChipStack({ color, className }: { color: string; className: string }) {
    return <svg viewBox="0 0 100 80" aria-hidden="true" className={className} fill={color}>
        {[52, 44, 36, 28].map(y => <g key={y}>
            <ellipse cx="50" cy={y + 5} rx="43" ry="19" fill="#100e17" opacity=".5" />
            <ellipse cx="50" cy={y} rx="43" ry="19" stroke="#f7e9d0" strokeWidth="2" />
            <ellipse cx="50" cy={y} rx="39" ry="16" fill="none" stroke="#f7e9d0" strokeWidth="6" strokeDasharray="10 13" />
        </g>)}
        <ellipse cx="50" cy="28" rx="28" ry="11" stroke="#f7e9d0" strokeWidth="1.5" />
        <path d="m50 21 7 7-7 7-7-7Z" fill="#f7e9d0" />
    </svg>;
}

/**
 * The hero's table: an oval with four seats, a trick in the middle and a hand at the bottom edge,
 * with a chip stack and a 66 token for the other two games. Illustration only: no names, no numbers.
 */
function HeroTable() {
    const seat = (avatar: string, color: string, place: string, backs: string) => <div className={`absolute ${place}`}>
        <div className={`absolute ${backs} flex`}>
            {[0, 1, 2].map(index => <span key={index} className="-ml-3 block h-9 w-6 first:ml-0 sm:h-11 sm:w-7" style={{ transform: `rotate(${(index - 1) * 9}deg)` }}><CardBack /></span>)}
        </div>
        <span className="relative block size-11 sm:size-14 lg:size-[68px]"><PlayerAvatar avatar={avatar} color={color} className="rounded-full shadow-[0_6px_18px_#0009]" /></span>
    </div>;

    return <div aria-hidden="true" className="relative mx-auto aspect-[16/11] w-full max-w-[560px] select-none lg:aspect-[16/10] lg:max-w-[660px]">
        {/* Rim, gold rail and felt. */}
        <div className="absolute inset-x-[3%] inset-y-[9%] rounded-[50%] lg:rounded-full bg-[linear-gradient(#252d2a,#0d1311)] shadow-[0_30px_70px_#000c,inset_0_2px_0_#ffffff1a]" />
        <div className="absolute inset-x-[5.5%] inset-y-[13%] rounded-[50%] lg:rounded-full border border-gold-500/45" />
        <div className="absolute inset-x-[7%] inset-y-[15.5%] rounded-[50%] lg:rounded-full bg-[radial-gradient(ellipse_at_50%_40%,var(--felt-light),var(--felt-base)_55%,var(--felt-dark))] shadow-[inset_0_6px_24px_#0008]" />
        <div className="absolute inset-x-[13%] inset-y-[24%] rounded-[50%] lg:rounded-full border border-white/[0.07]" />

        {seat("owl", "sapphire", "left-1/2 top-[3%] -translate-x-1/2", "left-full top-1 ml-2")}
        {seat("panda", "emerald", "left-[1%] top-1/2 -translate-y-1/2", "left-1/2 top-full -translate-x-1/2 mt-1.5")}
        {seat("cat", "ruby", "right-[1%] top-1/2 -translate-y-1/2", "left-1/2 top-full -translate-x-1/2 mt-1.5")}

        {/* The trick. */}
        <div className="absolute left-1/2 top-[47%] -translate-x-1/2 -translate-y-1/2">
            <div className="relative h-[92px] w-[150px] sm:h-[110px] sm:w-[190px]">
                {[
                    { card: { suit: "Spades", rank: "Ace" }, style: "left-0 top-2 -rotate-12" },
                    { card: { suit: "Hearts", rank: "Ten" }, style: "left-[24%] top-0 -rotate-3" },
                    { card: { suit: "Spades", rank: "Jack" }, style: "left-[48%] top-1 rotate-6" },
                    { card: { suit: "Diamonds", rank: "Nine" }, style: "right-0 top-3 rotate-12" }
                ].map(({ card, style }) => <div key={card.suit + card.rank} className={`absolute ${style}`}><PlayingCard card={card} small /></div>)}
            </div>
        </div>

        {/* Poker and Santase cues. */}
        <PokerChipStack color="#bd914d" className="absolute right-[19%] top-[60%] w-10 drop-shadow-lg sm:w-14" />
        <PokerChipStack color="#a3475d" className="absolute right-[25%] top-[66%] w-9 drop-shadow-lg sm:w-12" />
        <span className="absolute left-[19%] top-[62%] grid size-9 place-items-center rounded-full border-2 border-[#f7e9d0] bg-[#2f6f86] text-sm font-black text-[#f7e9d0] shadow-lg sm:size-11 sm:text-base">66</span>

        {/* The hand, over the bottom edge. */}
        <div className="absolute bottom-[-2%] left-1/2 flex -translate-x-1/2">
            {[{ suit: "Hearts", rank: "King" }, { suit: "Hearts", rank: "Queen" }, { suit: "Clubs", rank: "Ace" }, { suit: "Spades", rank: "Nine" }].map((card, index) =>
                <div key={card.suit + card.rank} className="-ml-6 first:ml-0 sm:-ml-7" style={{ transform: `translateY(${Math.abs(index - 1.5) * 6}px) rotate(${(index - 1.5) * 8}deg)` }}>
                    <PlayingCard card={card} small />
                </div>)}
        </div>
    </div>;
}

// Small art for each game card.
const beloteArt = <div className="relative h-[70px] w-[92px] -translate-y-9">
    {jacks.map((card, index) => <div key={card.suit} className="absolute left-1/2 top-0 -ml-[27px] origin-[50%_140%] scale-[.82]"
        style={{ transform: `translateX(${(index - 1.5) * 13}px) rotate(${(index - 1.5) * 10}deg) scale(.82)` }}>
        <PlayingCard card={card} small />
    </div>)}
</div>;

const pokerArt = <div className="relative h-[70px] w-[92px]">
    <div className="absolute left-[18px] top-0 -rotate-12 scale-[.82]"><PlayingCard card={{ suit: "Hearts", rank: "Ace" }} small /></div>
    <div className="absolute left-[42px] top-0 rotate-12 scale-[.82]"><PlayingCard card={{ suit: "Clubs", rank: "Ace" }} small /></div>
    <PokerChipStack color="#bd914d" className="absolute -left-1 bottom-[-6px] w-12 drop-shadow-lg" />
</div>;

const santaseArt = <div className="relative h-[70px] w-[92px]">
    <div className="absolute left-[14px] top-0 -rotate-[10deg] scale-[.82]"><PlayingCard card={{ suit: "Hearts", rank: "King" }} small /></div>
    <div className="absolute left-[38px] top-1 rotate-[8deg] scale-[.82]"><PlayingCard card={{ suit: "Hearts", rank: "Queen" }} small /></div>
    <span className="absolute -bottom-1 left-0 grid size-9 place-items-center rounded-full border-2 border-[#f7e9d0] bg-[#2f6f86] text-sm font-black text-[#f7e9d0] shadow-lg">66</span>
</div>;

const tones: Record<GameSection, string> = {
    belote: "hover:border-emerald-400/50 [--glow:#3fb67f33]",
    poker: "hover:border-rose-300/45 [--glow:#ad657c33]",
    santase: "hover:border-teal-300/50 [--glow:#3bb3b833]"
};

function GameCard({ game, title, badge, subtitle, tags, art, onPrepare }: {
    game: GameSection;
    title: string;
    badge: string;
    subtitle?: string;
    /** The ways to play it, shown as chips instead of a sentence. */
    tags?: readonly string[];
    art: ReactNode;
    onPrepare?: () => void;
}) {
    return <a href={`#/${game}`} onPointerDown={onPrepare} onFocus={onPrepare}
        className={`group relative flex min-h-32 items-center gap-4 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111d19] p-4 shadow-[0_14px_40px_#0007] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400 sm:p-5 md:max-lg:flex-col md:max-lg:items-stretch lg:gap-7 lg:pr-16 lg:hover:bg-[#14241e] ${tones[game]}`}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_20%,var(--glow),transparent_65%)]" />
        <span aria-hidden="true" className="relative shrink-0">{art}</span>
        <span className="relative min-w-0 flex-1">
            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-xl font-semibold">{title}</span>
                <span className="rounded-full border border-gold-500/35 px-2 py-0.5 text-[11px] font-semibold text-gold-400">{badge}</span>
            </span>
            {subtitle && <span className="mt-1 block text-sm leading-6 text-soft">{subtitle}</span>}
            {tags && <span className="mt-2.5 flex flex-wrap gap-1.5">
                {tags.map(tag => <span key={tag} className="rounded-md bg-white/[0.07] px-2 py-1 text-xs font-medium leading-4 text-soft transition-colors group-hover:bg-white/[0.11] group-hover:text-ink">{tag}</span>)}
            </span>}
        </span>
        <span aria-hidden="true" className="absolute right-4 top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full border border-white/12 text-soft transition group-hover:border-gold-500 group-hover:bg-gold-500 group-hover:text-felt-950 group-focus-visible:border-gold-500 group-focus-visible:text-gold-400 lg:grid">
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" /></svg>
        </span>
    </a>;
}

const benefits = [
    { icon: "♣", title: "Играй по твоя начин", text: "Избери игра, маса и настройки." },
    { icon: "♦", title: "Маса с приятели", text: "Прати код или линк. Може и само да гледат." },
    { icon: "♥", title: "Ботове на три нива", text: "Лесен, нормален и труден за празните места." }
];

const steps = ["Въведи име", "Седни на маса", "Покани приятели"];

// Questions about the site itself; each game's own are at the end of its rules page.
const questions: { q: string; a: string; link?: { href: string; label: string } }[] = [
    { q: "Безплатно ли е?", a: "Да. Няма такси за игра и залози с истински пари." },
    { q: "Трябва ли да инсталирам нещо?", a: "Не. Играеш направо в браузъра, на телефона или на компютъра." },
    { q: "За какво ми е профил?", a: "Профилът пази снимка, настройки, статистика и място в класирането. Без него играеш като гост." },
    { q: "Как да поканя приятели?", a: "Създай маса и им прати кода или линка ѝ. Могат да влязат и без профил." },
    { q: "Не знам белот. Откъде да започна?", a: "Има кратък урок: едно раздаване стъпка по стъпка, без профил.", link: { href: "#/belote/learn", label: "Към урока" } },
    { q: "Мога ли да играя сам?", a: "Да. Сложи ботове на празните места. Има ги във всяка игра." },
    { q: "Какво става, ако връзката прекъсне?", a: "Сайтът се свързва отново и те връща на мястото ти." }
];

const primaryCta = "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gold-500 px-6 font-bold text-felt-950 shadow-[0_8px_24px_#e5be7833] transition hover:bg-gold-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400";
const secondaryCta = "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-emerald-400/40 bg-emerald-400/[0.06] px-6 font-semibold text-emerald-200 transition hover:border-emerald-300/70 hover:bg-emerald-400/10 aria-expanded:border-emerald-300/70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400";

/** "Влез с код": finds which game the code belongs to and opens it there. */
function JoinByCode() {
    const [code, setCode] = useState("");
    const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

    async function submit(event: FormEvent) {
        event.preventDefault();
        const target = code.trim().toUpperCase();
        if (!/^[A-Z0-9]{6}$/.test(target)) { setState({ busy: false, error: "Кодът е 6 знака." }); return; }
        setState({ busy: true, error: null });
        const found = await findRoom(target);
        if (found.game) {
            // The game's page asks a guest for their name first, then joins.
            window.location.hash = tableHash(found.game, target, "join");
            return;
        }
        setState({ busy: false, error: found.error });
    }

    return <form onSubmit={event => void submit(event)} className="mt-3 max-w-sm">
        <label htmlFor="hero-code" className="sr-only">Код на масата</label>
        <div className="flex gap-2">
            <input id="hero-code" autoFocus maxLength={6} value={code} inputMode="text" autoCapitalize="characters" spellCheck={false} autoComplete="off"
                aria-invalid={!!state.error} aria-describedby="hero-code-hint"
                onChange={event => { setCode(event.target.value.toUpperCase()); setState({ busy: false, error: null }); }}
                placeholder="ABC234"
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-4 font-mono text-lg uppercase tracking-[0.25em] text-ink outline-none transition placeholder:text-[#8a9e93] focus:border-gold-500 aria-invalid:border-red-400" />
            <button type="submit" disabled={state.busy} className={`${primaryCta} px-5 disabled:cursor-wait disabled:opacity-70`}>
                {state.busy ? "Търсим…" : "Влез"}
            </button>
        </div>
        <p id="hero-code-hint" role={state.error ? "alert" : undefined} className={`mt-1.5 min-h-5 text-sm ${state.error ? "text-red-300" : "text-muted"}`}>
            {state.error ?? "Кодът е в поканата от домакина."}
        </p>
    </form>;
}

/** The home page: hero with the table, the three games, why play here, how to start, questions and the footer. */
export default function GameDashboard({ onPrepare }: {
    /** Starts loading a game before the tap finishes. */
    onPrepare?: (game: GameSection) => void;
}) {
    const account = useAccount();
    const accounts = account.status !== "off" && account.status !== "loading";
    const [open, setOpen] = useState<"create" | "code" | null>(null);
    const toggle = (panel: "create" | "code") => setOpen(current => current === panel ? null : panel);

    return (
        <main className="min-h-dvh overflow-x-clip bg-[#0a1210] pb-[env(safe-area-inset-bottom)] text-ink selection:bg-amber-400/30">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[720px] bg-[radial-gradient(ellipse_60%_55%_at_72%_32%,#17503a_0%,transparent_70%),radial-gradient(ellipse_50%_40%_at_10%_0%,#13261f_0%,transparent_70%)]" />
            <SiteTopbar />
            <div className="relative mx-auto max-w-6xl px-4 sm:px-8 lg:max-w-page">
                <section aria-labelledby="hero-title" className="grid items-center gap-8 pb-10 pt-8 sm:pt-12 lg:grid-cols-2 lg:gap-10 lg:pb-12 lg:pt-10">
                    <div className="max-w-xl">
                        <h1 id="hero-title" className="text-balance text-[2.5rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-[4.25rem]">
                            Играй карти с приятели
                        </h1>
                        <p className="mt-5 max-w-md text-pretty text-lg leading-8 text-soft">
                            Белот, Покер и Сантасе на една платформа. Създай маса, покани приятели и започни веднага.
                        </p>
                        <div className="mt-7 flex flex-col gap-3 min-[400px]:flex-row">
                            <button type="button" aria-expanded={open === "create"} aria-controls="hero-create" onClick={() => toggle("create")} className={primaryCta}>
                                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M10 4.5v11M4.5 10h11" /></svg>
                                Създай маса
                            </button>
                            <button type="button" aria-expanded={open === "code"} aria-controls="hero-code-panel" onClick={() => toggle("code")} className={secondaryCta}>
                                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="7" cy="12.5" r="3.5" /><path d="m9.5 10 6.5-6.5M13.5 6l2 2" /></svg>
                                Влез с код
                            </button>
                        </div>
                        {open === "create" && <div id="hero-create" className="mt-3 max-w-sm">
                            <p className="mb-2 text-sm text-muted">За коя игра е масата?</p>
                            <ul className="grid grid-cols-3 gap-2">
                                {(["belote", "poker", "santase"] as const).map(game => <li key={game}>
                                    <a href={createHash(game)} onPointerDown={() => onPrepare?.(game)}
                                        className="flex min-h-12 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-sm font-semibold transition hover:border-gold-500/60 hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-gold-400">
                                        {gameNames[game]}
                                    </a>
                                </li>)}
                            </ul>
                        </div>}
                        {open === "code" && <div id="hero-code-panel"><JoinByCode /></div>}
                        <a href="#/belote?quick" onPointerDown={() => onPrepare?.("belote")}
                            className="group mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] pl-3.5 pr-4 text-sm font-medium text-soft transition hover:border-gold-500/45 hover:bg-gold-500/10 hover:text-ink active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400">
                            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 text-gold-400" fill="currentColor"><path d="M11.5 1.5 4 11h5l-1 7.5L16 9h-5Z" /></svg>
                            Бърза игра на Белот
                        </a>
                    </div>
                    <HeroTable />
                </section>

                <div className="flex flex-col lg:flex-row lg:flex-wrap lg:gap-4">
                {/* Cups and the daily challenge need accounts, so a guest-only site has none. On desktop they share the row under the games. */}
                {accounts && <ProfileNote className="mb-3 md:mb-4 lg:mb-0 lg:w-full" />}
                {accounts && <CupBanner className="lg:order-1 lg:mb-0 lg:flex-1" />}
                {accounts && <DailyChallenge className="order-2 mt-3 md:mt-4 lg:mt-0 lg:flex-1" />}

                <section aria-label="Игри" className="grid gap-3 lg:w-full md:grid-cols-3 md:gap-4">
                    <GameCard game="belote" title="Белот" badge="32 карти" art={beloteArt} onPrepare={() => onPrepare?.("belote")}
                        tags={["Русенски", "Класически", "Персонализирани"]} />
                    <GameCard game="poker" title="Покер" badge="52 карти" art={pokerArt} onPrepare={() => onPrepare?.("poker")}
                        tags={["Texas Hold’em", "Ante"]} />
                    <GameCard game="santase" title="Сантасе" badge="24 карти" art={santaseArt} onPrepare={() => onPrepare?.("santase")}
                        subtitle="Бърза игра за двама" />
                </section>
                </div>

                <section aria-label="Защо тук" className="mt-8 sm:mt-10">
                    <ul className="grid gap-3 sm:grid-cols-3 sm:gap-5">
                        {benefits.map(benefit => <li key={benefit.title} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] p-4 sm:flex-col sm:gap-2">
                            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-gold-500/10 text-lg text-gold-500">{benefit.icon}</span>
                            <span>
                                <span className="block font-semibold">{benefit.title}</span>
                                <span className="mt-0.5 block text-sm leading-6 text-soft">{benefit.text}</span>
                            </span>
                        </li>)}
                    </ul>
                </section>

                <div className="mx-auto max-w-4xl lg:grid lg:max-w-none lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-x-12">
                    <section aria-labelledby="steps-title" className="mt-10 sm:mt-14">
                        <h2 id="steps-title" className="text-lg font-semibold sm:text-xl">Как се играе</h2>
                        <ol className="mt-4 grid grid-cols-3 gap-2 sm:gap-5 lg:grid-cols-1 lg:gap-3">
                            {steps.map((step, index) => <li key={step} className="flex flex-col items-center gap-2 text-center text-sm sm:flex-row sm:text-left sm:text-base lg:gap-3 lg:rounded-xl lg:border lg:border-white/[0.06] lg:bg-white/[0.025] lg:p-3.5">
                                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full border border-gold-500/50 font-bold text-gold-400">{index + 1}</span>
                                <span className="font-medium">{step}</span>
                            </li>)}
                        </ol>
                    </section>

                    <section aria-labelledby="faq-title" className="mt-10 sm:mt-14">
                        <h2 id="faq-title" className="text-lg font-semibold sm:text-xl">Въпроси</h2>
                        <div className="mt-4 divide-y divide-line/50 rounded-xl border border-white/[0.06]">
                            {questions.map(item => <details key={item.q} className="group px-4">
                                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-soft transition hover:text-ink sm:text-base [&::-webkit-details-marker]:hidden">
                                    {item.q}
                                    <span aria-hidden="true" className="text-lg text-gold-500 transition-transform group-open:rotate-45">+</span>
                                </summary>
                                <p className="pb-4 text-sm leading-6 text-soft">{item.a}{item.link && <> <a href={item.link.href} className="font-medium text-gold-400 underline underline-offset-4">{item.link.label}</a></>}</p>
                            </details>)}
                        </div>
                    </section>
                </div>
                <div className="mx-auto max-w-4xl lg:max-w-none"><SiteFooter /></div>
            </div>
        </main>
    );
}
