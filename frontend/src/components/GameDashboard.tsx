import { useAccount } from "../services/account";
import AccountButton from "./AccountButton";
import FriendsLink from "./FriendsLink";
import PlayingCard from "./PlayingCard";
import SiteFooter from "./ui/SiteFooter";

const displayHand = [
    { suit: "Clubs", rank: "Jack" },
    { suit: "Diamonds", rank: "Jack" },
    { suit: "Hearts", rank: "Jack" },
    { suit: "Spades", rank: "Jack" }
];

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

const features = [
    { icon: "♣", title: "Русенски или класически правила", text: "Домакинът избира: русенски — с кертик и 400 за четири аса в Без коз, или класически — без тях." },
    { icon: "♦", title: "Частна маса с линк", text: "Пращаш код или линк. Масата се вижда само от поканените, освен ако не я обявиш." },
    { icon: "♥", title: "Ботове на три нива", text: "Липсва четвърти? Лесен, нормален или труден бот сяда на мястото и вижда само своите карти, точно като човек." },
    { icon: "♠", title: "Гледане на игри", text: "Влез като зрител на масата на приятели, без да заемаш място." },
    { icon: "★", title: "Статистика и класиране", text: "С профил пазиш историята си, процента победи и мястото си в класирането." },
    { icon: "◆", title: "И Тексас Холдем", text: "Покер турнир с чипове за забавление, за когато ви се играе нещо друго." }
];

const steps = [
    { title: "Въведи име", text: "Без регистрация. Профил е нужен само за статистика и класиране." },
    { title: "Седни на маса", text: "„Бърза игра“ те слага при други играчи, а „Игра с приятели“ прави ваша маса." },
    { title: "Покани и раздавай", text: "Прати линка. Празните места можеш да попълниш с ботове." }
];

const questions = [
    { q: "Безплатно ли е?", a: "Да. Няма такси, абонамент или залози с истински пари." },
    { q: "Трябва ли ми профил?", a: "Не. Играеш като гост. Профилът пази снимка, настройки, статистика и място в класирането." },
    { q: "Работи ли на телефон?", a: "Да, във всеки съвременен браузър. Можеш да добавиш сайта към началния екран като приложение." },
    { q: "Русенски или класически правила?", a: "Русенските броят точките така, както се играе в Русе — с кертик, капо 44 в Без коз и 400 за четири аса. Класическите са без тях. Домакинът избира правилата в стаята, преди играта да започне; бързата игра е по русенски.", link: { href: "/pravila/belot/", text: "Виж правилата" } },
    { q: "Какво става, ако връзката прекъсне?", a: "Приложението се свързва отново само и те връща на мястото ти на масата." }
];

const primaryCta = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gold-500 px-6 text-base font-bold text-felt-950 shadow-[0_8px_24px_#e5be7833] transition hover:bg-gold-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400";
const secondaryCta = "inline-flex min-h-12 items-center justify-center rounded-xl border border-gold-500/60 px-6 text-base font-semibold text-gold-400 transition hover:border-gold-400 hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400";

export default function GameDashboard({ onChooseBelote, onChoosePoker }: {
    onChooseBelote: () => void;
    onChoosePoker: () => void;
}) {
    const account = useAccount();
    return (
        <main className="min-h-dvh bg-[#0b1413] px-5 text-[#f6f4eb] selection:bg-amber-400/30 sm:px-8">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
            <div className="relative mx-auto max-w-5xl">
                <header className="relative flex h-20 items-center justify-center border-b border-[#29463b]">
                    {account.status !== "off" && account.status !== "loading" && <div className="absolute left-0 flex items-center gap-1.5 sm:gap-2">
                    <a href="#/leaderboard" aria-label="Класиране" title="Класиране"
                        className="flex min-h-10 items-center gap-2 rounded-full border border-white/10 px-2.5 text-sm sm:px-3 font-medium text-[#c9d4cd] transition hover:border-[#e5be78]/50 hover:text-[#f6f4eb]">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-[18px] text-[#e5be78]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 3.5h8v4a4 4 0 0 1-8 0Zm0 1.5H3.5v1A2.5 2.5 0 0 0 6 8.5M14 5h2.5v1A2.5 2.5 0 0 1 14 8.5M10 11.5V14m-3 2.5h6M8 14h4v2.5H8Z" />
                        </svg>
                        <span className="hidden sm:inline">Класиране</span>
                    </a>
                    <FriendsLink />
                    </div>}
                    <AccountButton className="absolute right-0" />
                    <span className="mr-3 hidden text-3xl text-[#e5be78] min-[400px]:inline" aria-hidden="true">♠</span>
                    <span className="text-xl font-bold tracking-tight min-[400px]:text-2xl">Belot<span className="text-[#e5be78]">Ruse</span></span>
                </header>
                <section aria-labelledby="hero-title" className="pb-12 pt-12 text-center sm:pb-16 sm:pt-20">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-400">Безплатно · без сваляне<span className="hidden sm:inline"> · на телефон и компютър</span></p>
                    <h1 id="hero-title" className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
                        Белот онлайн с приятели <span className="text-gold-500">— по русенски или класически</span>
                    </h1>
                    <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-7 text-soft sm:text-lg">
                        Ти избираш правилата. Направи маса, прати линк и раздавайте след минута. Или натисни „Бърза игра“ и седни с други играчи — ботовете попълват празните места.
                    </p>
                    <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                        <a href="#/belote?quick" className={primaryCta}>
                            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="currentColor"><path d="M11.5 1.5 4 11h5l-1 7.5L16 9h-5Z" /></svg>
                            Бърза игра
                        </a>
                        <a href="#/belote" className={secondaryCta}>Игра с приятели</a>
                    </div>
                </section>
                <section aria-labelledby="games-title" className="pb-10 sm:pb-16">
                    <h2 id="games-title" className="mb-7 text-2xl font-semibold tracking-tight sm:mb-10 sm:text-3xl">Избери игра</h2>
                    <div className="grid gap-5 sm:grid-cols-[1.25fr_1fr] sm:gap-6">
                        <button type="button" onClick={onChooseBelote}
                            aria-label="Играй белот"
                            className="group relative flex min-h-80 cursor-pointer flex-col overflow-hidden rounded-3xl border border-[#6d8c72] bg-[#174733] p-6 text-left shadow-xl transition duration-200 hover:border-[#e5be78] hover:bg-[#1d553c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5be78] sm:min-h-[400px] sm:p-8">
                            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_65%_25%,#41835b55,transparent_75%)]" />
                            <div aria-hidden="true" className="pointer-events-none relative flex flex-1 items-center justify-center pb-6 pt-3">
                                <div className="relative h-36 w-56 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none sm:h-44">
                                    {displayHand.map((card, index) => (
                                        <div key={card.suit} className="absolute left-1/2 top-0 -ml-[34px] origin-[50%_130%] sm:-ml-[46px]"
                                            style={{ transform: `translateX(${(index - 1.5) * 29}px) rotate(${(index - 1.5) * 12}deg)` }}>
                                            <PlayingCard card={card} />
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="relative flex items-end justify-between gap-4">
                                <div>
                                    <h2 className="text-3xl font-semibold sm:text-4xl">Белот</h2>
                                </div>
                                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#e5be78] text-[#17241d] shadow-[0_4px_16px_#0003] transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M5 12h14m-6-6 6 6-6 6" />
                                    </svg>
                                </span>
                            </div>
                        </button>
                        <button type="button" onClick={onChoosePoker} aria-label="Играй покер"
                            className="group relative flex min-h-80 cursor-pointer flex-col overflow-hidden rounded-3xl border border-[#956473] bg-[#39232c] p-6 text-left shadow-xl transition-[transform,border-color,box-shadow] duration-300 hover:border-[#e5be78] hover:shadow-[0_16px_40px_#10091080,0_0_30px_#d39a5520] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5be78] motion-safe:hover:-translate-y-1 sm:min-h-[400px] sm:p-8">
                            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_55%_30%,#ad657c55,transparent_70%)]" />
                            <div aria-hidden="true" className="pointer-events-none relative flex flex-1 items-center justify-center pb-6 pt-3">
                                <div className="relative h-36 w-56 transition-transform duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-2 sm:h-44">
                                    <div className="absolute left-[68px] top-0 -rotate-12 transition-transform duration-300 motion-safe:group-hover:-rotate-[17deg]">
                                        <PlayingCard card={{ suit: "Hearts", rank: "Ace" }} />
                                    </div>
                                    <div className="absolute left-[114px] top-0 rotate-12 transition-transform duration-300 motion-safe:group-hover:rotate-[17deg]">
                                        <PlayingCard card={{ suit: "Clubs", rank: "Ace" }} />
                                    </div>
                                    <PokerChipStack color="#a3475d" className="absolute -left-1 bottom-0 w-24 drop-shadow-lg sm:w-28" />
                                    <PokerChipStack color="#bd914d" className="absolute bottom-[-10px] left-12 w-24 drop-shadow-lg sm:left-14 sm:w-28" />
                                    <svg viewBox="0 0 24 24" className="absolute -top-3 left-6 size-5 text-[#f5d99c]" fill="currentColor"><path d="m12 0 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" /></svg>
                                </div>
                            </div>
                            <div className="relative flex items-end justify-between gap-4">
                                <div>
                                    <h2 id="poker-title" className="text-3xl font-semibold sm:text-4xl">Покер</h2>
                                </div>
                                <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-[#e5be78] text-[#35212b] shadow-[0_4px_16px_#0003] transition-transform duration-300 motion-safe:group-hover:translate-x-1">
                                    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                                </span>
                            </div>
                        </button>
                    </div>
                </section>
                <section aria-labelledby="features-title" className="border-t border-line/60 py-12 sm:py-16">
                    <h2 id="features-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">Защо BelotRuse</h2>
                    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {features.map(feature => <li key={feature.title} className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-5">
                            <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-gold-500/10 text-xl text-gold-500">{feature.icon}</span>
                            <h3 className="mt-4 font-semibold">{feature.title}</h3>
                            <p className="mt-1.5 text-sm leading-6 text-soft">{feature.text}</p>
                        </li>)}
                    </ul>
                </section>
                <section aria-labelledby="steps-title" className="border-t border-line/60 py-12 sm:py-16">
                    <h2 id="steps-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">Как се играе</h2>
                    <ol className="mt-8 grid gap-6 sm:grid-cols-3">
                        {steps.map((step, index) => <li key={step.title} className="flex gap-4 sm:block">
                            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full border border-gold-500/50 font-bold text-gold-400">{index + 1}</span>
                            <div>
                                <h3 className="font-semibold sm:mt-4">{step.title}</h3>
                                <p className="mt-1.5 text-sm leading-6 text-soft">{step.text}</p>
                            </div>
                        </li>)}
                    </ol>
                </section>
                <section aria-labelledby="faq-title" className="border-t border-line/60 py-12 sm:py-16">
                    <h2 id="faq-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">Често задавани въпроси</h2>
                    <div className="mt-8 divide-y divide-line/60 rounded-2xl border border-white/[0.07] bg-white/[0.02]">
                        {questions.map(item => <details key={item.q} className="group px-5">
                            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                                {item.q}
                                <span aria-hidden="true" className="text-xl text-gold-500 transition-transform group-open:rotate-45">+</span>
                            </summary>
                            <p className="pb-5 text-sm leading-6 text-soft">
                                {item.a}
                                {item.link && <> <a href={item.link.href} className="text-gold-400 underline underline-offset-4">{item.link.text}</a></>}
                            </p>
                        </details>)}
                    </div>
                    <div className="mt-10 text-center">
                        <a href="#/belote?quick" className={primaryCta}>Започни игра</a>
                    </div>
                </section>
                <SiteFooter />
            </div>
        </main>
    );
}
