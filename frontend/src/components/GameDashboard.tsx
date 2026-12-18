import type { ReactNode } from "react";
import { labels } from "../services/uiText";
import { rulesPages } from "../services/rulesPages";
import AccountButton from "./AccountButton";
import FriendsLink from "./FriendsLink";
import PlayingCard from "./PlayingCard";
import SiteFooter from "./ui/SiteFooter";
import SiteMenu from "./ui/SiteMenu";
import { useAccount } from "../services/account";
import { Wordmark } from "./ui/Brand";
import CupBanner from "./CupBanner";

const jacks = ["Clubs", "Diamonds", "Hearts", "Spades"].map(suit => ({ suit, rank: "Jack" }));

function PokerChipStack({ color, className }: { color: string; className: string }) {
    return <svg viewBox="0 0 100 80" className={className} fill={color}>
        {[52, 44, 36, 28].map(y => <g key={y}>
            <ellipse cx="50" cy={y + 5} rx="43" ry="19" fill="#100e17" opacity=".5" />
            <ellipse cx="50" cy={y} rx="43" ry="19" stroke="#f7e9d0" strokeWidth="2" />
            <ellipse cx="50" cy={y} rx="39" ry="16" fill="none" stroke="#f7e9d0" strokeWidth="6" strokeDasharray="10 13" />
        </g>)}
        <ellipse cx="50" cy="28" rx="28" ry="11" stroke="#f7e9d0" strokeWidth="1.5" />
        <path d="m50 21 7 7-7 7-7-7Z" fill="#f7e9d0" />
    </svg>;
}

// Small art for each game card. Motion only on hover, and none at all with reduced motion.
const beloteArt = <div className="relative h-[84px] w-[124px] transition-transform duration-300 motion-safe:group-hover:-translate-y-1 sm:h-28 sm:w-40">
    {jacks.map((card, index) => <div key={card.suit} className="absolute left-1/2 top-0 -ml-[27px] origin-[50%_140%] sm:-ml-8"
        style={{ transform: `translateX(${(index - 1.5) * 18}px) rotate(${(index - 1.5) * 11}deg)` }}>
        <PlayingCard card={card} small />
    </div>)}
</div>;

const pokerArt = <div className="relative h-[84px] w-[124px] transition-transform duration-300 motion-safe:group-hover:-translate-y-1 sm:h-28 sm:w-40">
    <div className="absolute left-[30px] top-0 -rotate-12 sm:left-[38px]"><PlayingCard card={{ suit: "Hearts", rank: "Ace" }} small /></div>
    <div className="absolute left-[62px] top-0 rotate-12 sm:left-[78px]"><PlayingCard card={{ suit: "Clubs", rank: "Ace" }} small /></div>
    <PokerChipStack color="#a3475d" className="absolute -left-1 bottom-[-6px] w-16 drop-shadow-lg sm:w-20" />
    <PokerChipStack color="#bd914d" className="absolute bottom-[-12px] left-8 w-16 drop-shadow-lg sm:left-10 sm:w-20" />
</div>;

const santaseArt = <div className="relative h-[84px] w-[124px] transition-transform duration-300 motion-safe:group-hover:-translate-y-1 sm:h-28 sm:w-40">
    <div className="absolute left-[24px] top-0 -rotate-[10deg] sm:left-[30px]"><PlayingCard card={{ suit: "Hearts", rank: "King" }} small /></div>
    <div className="absolute left-[54px] top-1 rotate-[8deg] sm:left-[68px]"><PlayingCard card={{ suit: "Hearts", rank: "Queen" }} small /></div>
    <span className="absolute -bottom-1 left-0 grid size-11 place-items-center rounded-full border-2 border-[#f7e9d0] bg-[#2f5d86] text-base font-black text-[#f7e9d0] shadow-lg sm:size-12">66</span>
</div>;

function GameCard({ title, subtitle, art, tone, onClick, onPrepare }: {
    title: string;
    subtitle: string;
    art: ReactNode;
    tone: "belote" | "poker" | "santase";
    onClick: () => void;
    onPrepare?: () => void;
}) {
    const colors = {
        belote: "border-[#6d8c72] bg-[#174733] hover:bg-[#1b5039] [--glow:#41835b55]",
        poker: "border-[#956473] bg-[#39232c] hover:bg-[#42282f] [--glow:#ad657c55]",
        santase: "border-[#5f7f9c] bg-[#1c3346] hover:bg-[#213b51] [--glow:#4f86b455]"
    }[tone];
    return <button type="button" onClick={onClick} onPointerDown={onPrepare} onFocus={onPrepare} aria-label={`${title}. ${subtitle}`}
        className={`group relative flex min-h-36 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-2xl border p-4 text-left shadow-xl transition-colors duration-200 hover:border-gold-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400 md:min-h-72 md:flex-col md:items-stretch md:rounded-3xl md:p-6 ${colors}`}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,var(--glow),transparent_70%)]" />
        <span aria-hidden="true" className="relative order-last flex shrink-0 justify-center md:order-none md:flex-1 md:items-center">{art}</span>
        <span className="relative flex min-w-0 flex-1 items-end justify-between gap-3 md:flex-none">
            <span className="min-w-0">
                <span className="block text-2xl font-semibold lg:text-3xl">{title}</span>
                <span className="mt-1 block text-sm text-soft">{subtitle}</span>
            </span>
            <span aria-hidden="true" className="hidden size-11 shrink-0 place-items-center rounded-full bg-gold-500 text-felt-950 transition-transform duration-200 motion-safe:group-hover:translate-x-1 md:grid">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
            </span>
        </span>
    </button>;
}

const benefits = [
    { icon: "♣", title: "Твоите правила", text: "Русенски или класически, избира домакинът." },
    { icon: "♦", title: "Маса с приятели", text: "Прати код или линк. Може и само да гледат." },
    { icon: "♥", title: "Ботове на три нива", text: "Лесен, нормален и труден за празните места." }
];

const steps = ["Въведи име", "Седни на маса", "Покани приятели"];

const questions = [
    { q: "Безплатно ли е?", a: "Да. Няма такси, абонамент или залози с истински пари." },
    { q: "За какво ми е профил?", a: "Профилът пази снимка, настройки, статистика и място в класирането. Без него играеш като гост." },
    { q: "Русенски или класически правила?", a: "Русенските са с кертик, капо 44 в Без коз и 400 за четири аса. Класическите са без тях. Бързата игра е по русенски.", link: { href: rulesPages.belote.path, text: "Виж правилата" } },
    { q: "Какво е сантасе?", a: "Игра на 66 за двама с 24 карти: с обяви 20 и 40, затваряне и мач до 11. Играй срещу приятел или бот.", link: { href: rulesPages.santase.path, text: "Виж правилата" } },
    { q: "Какво става, ако връзката прекъсне?", a: "Приложението се свързва отново и те връща на мястото ти." }
];

const primaryCta = "inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gold-500 px-5 font-bold text-felt-950 shadow-[0_8px_24px_#e5be7833] transition hover:bg-gold-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400 sm:flex-none sm:px-7";
const secondaryCta = "inline-flex min-h-12 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-gold-500/60 px-5 font-semibold text-gold-400 transition hover:border-gold-400 hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400 sm:flex-none sm:px-7";

/** The home page: a short hero, the three games, three benefits, how to start, a collapsed FAQ and the footer. */
export default function GameDashboard({ onChooseBelote, onChoosePoker, onChooseSantase, onPrepare }: {
    onChooseBelote: () => void;
    onChoosePoker: () => void;
    onChooseSantase: () => void;
    /** Starts loading a game before the tap finishes. */
    onPrepare?: (game: "belote" | "poker" | "santase") => void;
}) {
    const account = useAccount();
    const accounts = account.status !== "off" && account.status !== "loading";
    return (
        <main className="min-h-dvh overflow-x-clip bg-[#0b1413] px-4 pb-[env(safe-area-inset-bottom)] text-ink selection:bg-amber-400/30 sm:px-8">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
            <div className="relative mx-auto max-w-4xl">
                {/* The sides are absolutely placed, so the wordmark stays centred whatever they hold. */}
                <header className="relative flex h-16 items-center justify-center border-b border-line/60 pt-[env(safe-area-inset-top)] sm:h-20">
                    {accounts && <div className="absolute left-0 hidden items-center gap-2 sm:flex">
                        <a href="#/leaderboard" className="flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-3 text-sm font-medium text-soft transition hover:border-gold-500/50 hover:text-ink">
                            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px] text-gold-500" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M6 3.5h8v4a4 4 0 0 1-8 0Zm0 1.5H3.5v1A2.5 2.5 0 0 0 6 8.5M14 5h2.5v1A2.5 2.5 0 0 1 14 8.5M10 11.5V14m-3 2.5h6M8 14h4v2.5H8Z" />
                            </svg>
                            Класиране
                        </a>
                        <FriendsLink />
                    </div>}
                    <AccountButton className="absolute right-0" />
                    <SiteMenu className="!absolute left-0 sm:hidden" />
                    <span className="text-xl font-bold tracking-tight sm:text-2xl">
                        <span aria-hidden="true" className="mr-2 text-gold-500">♠</span><Wordmark />
                    </span>
                </header>

                <section aria-labelledby="hero-title" className="pb-8 pt-8 text-center sm:pb-12 sm:pt-14">
                    <p className="text-xs font-medium text-gold-400 sm:text-sm">Без регистрация · Работи на телефон и компютър</p>
                    <h1 id="hero-title" className="mx-auto mt-3 max-w-2xl text-balance text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
                        Играй Белот, Покер и Сантасе онлайн
                    </h1>
                    <p className="mx-auto mt-3 max-w-md text-pretty text-base leading-7 text-soft">
                        Създай маса, покани приятели или започни бърза игра с ботове.
                    </p>
                    <div className="mx-auto mt-6 flex max-w-md flex-col gap-3 min-[380px]:flex-row sm:max-w-none sm:justify-center">
                        <a href="#/belote?quick" className={primaryCta}>
                            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="currentColor"><path d="M11.5 1.5 4 11h5l-1 7.5L16 9h-5Z" /></svg>
                            {labels.quickGame}
                        </a>
                        <a href="#/belote" className={secondaryCta}>{labels.playWithFriends}</a>
                    </div>
                </section>

                {/* Cups need accounts, so a guest-only site has none. */}
                {accounts && <CupBanner />}
                <section aria-label="Игри" className="grid gap-3 md:grid-cols-3 md:gap-4 lg:gap-5">
                    <GameCard title="Белот" subtitle="Русенски или класически правила" art={beloteArt} tone="belote" onClick={onChooseBelote} onPrepare={() => onPrepare?.("belote")} />
                    <GameCard title="Покер" subtitle="Texas Hold’em с приятели" art={pokerArt} tone="poker" onClick={onChoosePoker} onPrepare={() => onPrepare?.("poker")} />
                    <GameCard title="Сантасе" subtitle="66 за двама, с приятел или бот" art={santaseArt} tone="santase" onClick={onChooseSantase} onPrepare={() => onPrepare?.("santase")} />
                </section>

                <section aria-label="Защо тук" className="mt-10 sm:mt-14">
                    <ul className="grid gap-3 sm:grid-cols-3 sm:gap-5">
                        {benefits.map(benefit => <li key={benefit.title} className="flex items-start gap-3 sm:flex-col sm:gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] p-4">
                            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-gold-500/10 text-lg text-gold-500">{benefit.icon}</span>
                            <span>
                                <span className="block font-semibold">{benefit.title}</span>
                                <span className="mt-0.5 block text-sm leading-6 text-soft">{benefit.text}</span>
                            </span>
                        </li>)}
                    </ul>
                </section>

                <section aria-labelledby="steps-title" className="mt-10 sm:mt-14">
                    <h2 id="steps-title" className="text-lg font-semibold sm:text-xl">Как се играе</h2>
                    <ol className="mt-4 grid grid-cols-3 gap-2 sm:gap-5">
                        {steps.map((step, index) => <li key={step} className="flex flex-col items-center gap-2 text-center text-sm sm:flex-row sm:text-left sm:text-base">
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
                            <p className="pb-4 text-sm leading-6 text-soft">
                                {item.a}
                                {item.link && <> <a href={item.link.href} className="text-gold-400 underline underline-offset-4">{item.link.text}</a></>}
                            </p>
                        </details>)}
                    </div>
                </section>
                <SiteFooter />
            </div>
        </main>
    );
}
