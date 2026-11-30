import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import PlayingCard from "./PlayingCard";
import SuitIcon from "./SuitIcon";

// Every number here mirrors the game engine (CardPointValues, CardRules, PlayRules,
// BiddingService, AnnouncementService, RuseScoringOptions and RuseScoringRules).

const sections = [
    { id: "goal", title: "Цел и отбори" },
    { id: "deal", title: "Цепене и раздаване" },
    { id: "bidding", title: "Обявяване" },
    { id: "cards", title: "Сила и точки на картите" },
    { id: "play", title: "Игра на ръцете" },
    { id: "declarations", title: "Анонси и белот" },
    { id: "scoring", title: "Точкуване" },
    { id: "table", title: "Сваляне, време и ботове" }
] as const;

type SectionId = typeof sections[number]["id"];

const trumpOrder = [["Jack", 20], ["Nine", 14], ["Ace", 11], ["Ten", 10], ["King", 4], ["Queen", 3], ["Eight", 0], ["Seven", 0]] as const;
const plainOrder = [["Ace", 11], ["Ten", 10], ["King", 4], ["Queen", 3], ["Jack", 2], ["Nine", 0], ["Eight", 0], ["Seven", 0]] as const;
const rankLabel: Record<string, string> = { Seven: "7", Eight: "8", Nine: "9", Ten: "10", Jack: "J", Queen: "Q", King: "K", Ace: "A" };

function RankLadder({ title, order, suit }: { title: string; order: readonly (readonly [string, number])[]; suit: string }) {
    const red = suit === "Hearts" || suit === "Diamonds";
    return (
        <figure className="rounded-2xl border border-felt-700 bg-felt-900/70 p-4">
            <figcaption className="mb-3 flex items-center gap-2 text-sm font-semibold text-gold-400">
                <SuitIcon suit={suit} className={`size-4 ${red ? "text-[#e0687a]" : "text-slate-100"}`} />{title}
            </figcaption>
            <ol className="grid grid-cols-8 gap-1" aria-label={`${title}: от най-силна към най-слаба`}>
                {order.map(([rank, points]) => (
                    <li key={rank} className="flex flex-col items-center gap-1">
                        <span className={`grid h-11 w-full max-w-10 place-items-center rounded-md border border-stone-300 bg-[#fff9eb] text-base font-bold shadow-sm ${red ? "text-[#be2940]" : "text-[#192333]"}`}>
                            {rankLabel[rank]}
                        </span>
                        <span className={`text-xs tabular-nums ${points ? "font-semibold text-slate-100" : "text-muted"}`}>{points}</span>
                    </li>
                ))}
            </ol>
            <p className="mt-2 text-xs text-muted">Отляво надясно: от най-силната към най-слабата карта. Отдолу са точките.</p>
        </figure>
    );
}

function Fan({ cards, label }: { cards: { suit: string; rank: string }[]; label: string }) {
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

function Fact({ value, label }: { value: ReactNode; label: string }) {
    return (
        <div className="rounded-xl border border-felt-700 bg-felt-900/70 px-4 py-3">
            <div className="text-2xl font-bold tabular-nums text-gold-400">{value}</div>
            <div className="text-xs text-muted">{label}</div>
        </div>
    );
}

function Example({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="rounded-xl border-l-4 border-gold-500 bg-gold-500/10 px-4 py-3 text-sm">
            <p className="mb-1 font-semibold text-gold-400">{title}</p>
            <div className="text-slate-200">{children}</div>
        </div>
    );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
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

const prose = "space-y-4 text-[15px] leading-relaxed text-slate-200 [&_strong]:font-semibold [&_strong]:text-white";

function content(id: SectionId): ReactNode {
    switch (id) {
        case "goal": return <div className={prose}>
            <p>Играят <strong>четирима</strong> в два отбора. Партньорите седят един срещу друг. Използват се <strong>32 карти</strong> — от седмица до асо във всяка боя.</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="151" label="точки за победа" />
                <Fact value="32" label="карти" />
                <Fact value="8" label="ръце на раздаване" />
            </div>
            <p>Мачът печели отборът, който първи събере <strong>151 точки</strong> и е <strong>пред</strong> противника. При равенство се играе още. Мачът не може да приключи с <strong>висящо раздаване</strong> или с <strong>капо</strong> — след тях винаги следва ново раздаване.</p>
        </div>;
        case "deal": return <div className={prose}>
            <p>Играе се <strong>обратно на часовниковата стрелка</strong>. Раздаващият се сменя всяко раздаване.</p>
            <p>Играчът <strong>преди</strong> раздаващия цепи тестето, като избере карта. Има 15 секунди — иначе тестето се цепи на случайно място.</p>
            <p>Всеки получава <strong>5 карти</strong> (3 + 2), следва обявяването, а след него още <strong>3 карти</strong> — общо 8. Първи обявява и първи играе играчът <strong>след</strong> раздаващия.</p>
        </div>;
        case "bidding": return <div className={prose}>
            <p>Всеки по ред казва <strong>пас</strong> или обява, по-висока от текущата. Редът от най-ниската към най-високата:</p>
            <ol className="flex flex-wrap items-center gap-1.5 text-sm" aria-label="Обяви от най-ниската към най-високата">
                {[["Clubs", "Спатия"], ["Diamonds", "Каро"], ["Hearts", "Купа"], ["Spades", "Пика"]].map(([suit, name]) => (
                    <li key={suit} className="flex items-center gap-1.5 rounded-full bg-[#fff9eb] px-3 py-1 font-semibold text-[#17241d]">
                        <SuitIcon suit={suit} colored className="size-3.5" />{name}
                    </li>
                ))}
                <li className="rounded-full bg-[#fff9eb] px-3 py-1 font-semibold text-[#17241d]">Без коз</li>
                <li className="rounded-full bg-gold-500 px-3 py-1 font-semibold text-felt-950">Всичко коз</li>
            </ol>
            <ul className="list-disc space-y-2 pl-5">
                <li>След обява и <strong>три паса</strong> поред обявата остава.</li>
                <li>Ако и четиримата пасуват без обява, се <strong>цепи и раздава наново</strong>.</li>
                <li><strong>Контра (×2)</strong> може да каже противниковият отбор на последната обява.</li>
                <li><strong>Реконтра (×4)</strong> може да каже обявилият отбор след контра.</li>
                <li>Нова, по-висока обява отменя контрата и реконтрата.</li>
            </ul>
        </div>;
        case "cards": return <div className={prose}>
            <p>При обява на боя тя е <strong>коз</strong>. При <strong>Всичко коз</strong> всяка боя е коз, а при <strong>Без коз</strong> няма коз.</p>
            <div className="grid gap-3 md:grid-cols-2">
                <RankLadder title="Коз" order={trumpOrder} suit="Hearts" />
                <RankLadder title="Не коз" order={plainOrder} suit="Spades" />
            </div>
            <p>Последната ръка носи още <strong>10 точки</strong>. Общо точки в раздаване:</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="162" label="боя" />
                <Fact value="258" label="всичко коз" />
                <Fact value="260" label="без коз (×2)" />
            </div>
            <p className="text-sm text-muted">При Без коз точките от картите и последната ръка се удвояват.</p>
        </div>;
        case "play": return <div className={prose}>
            <p>Първата ръка започва играчът след раздаващия; всяка следваща — този, който е взел предишната. Първата карта може да е всяка.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>Трябва да <strong>отговориш на боята</strong>, ако имаш от нея.</li>
                <li>Когато се играе <strong>коз</strong> (а при Всичко коз — във всяка боя), трябва да <strong>качиш</strong> над най-силната карта на масата, ако можеш — дори ако ръката е на партньора ти.</li>
                <li>Ако нямаш от боята при игра на боя:
                    <ul className="mt-2 list-[circle] space-y-1.5 pl-5">
                        <li>ако ръката е на <strong>партньора</strong> ти, играеш каквото искаш;</li>
                        <li>иначе трябва да <strong>цакаш</strong> с коз, ако имаш;</li>
                        <li>ако противникът вече е цакал, трябва да <strong>надцакаш</strong>, ако можеш — иначе играеш каквото искаш.</li>
                    </ul>
                </li>
                <li>При Без коз и Всичко коз, ако нямаш от боята, играеш каквото искаш.</li>
            </ul>
            <p className="text-sm text-muted">Играта показва само картите, които можеш да играеш.</p>
        </div>;
        case "declarations": return <div className={prose}>
            <p>Анонсите се обявяват с <strong>първата ти карта</strong> в раздаването. При <strong>Без коз няма анонси и белот</strong>.</p>
            <Fan label="Пример: Терца от купа — седмица, осмица, деветка" cards={[{ suit: "Hearts", rank: "Seven" }, { suit: "Hearts", rank: "Eight" }, { suit: "Hearts", rank: "Nine" }]} />
            <Table head={["Поредни карти от една боя", "Точки"]} rows={[
                ["Терца — 3 карти", 20],
                ["Кварта — 4 карти", 50],
                ["Квинта — 5 и повече карти", 100]
            ]} />
            <Table head={["Каре — четири еднакви карти", "Точки"]} rows={[
                ["Четири валета", 200],
                ["Четири деветки", 150],
                ["Четири аса, десетки, попа или дами", 100],
                ["Седмици и осмици", "—"]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>Поредността е 7, 8, 9, 10, J, Q, K, A. Една карта не може да участва в два анонса.</li>
                <li>Точки за поредни карти взема само отборът с <strong>най-силния</strong> анонс (по-дълъг, а при равна дължина — с по-висока карта), но за всичките си обявени поредици. Същото важи за каретата.</li>
            </ul>
            <Fan label="Пример: белот — поп и дама коз" cards={[{ suit: "Spades", rank: "King" }, { suit: "Spades", rank: "Queen" }]} />
            <p><strong>Белот</strong> — поп и дама от коз (при Всичко коз — от всяка боя) носят <strong>20 точки</strong>. Казва се, когато играеш първата от двете карти, докато държиш и другата. Белотът не се състезава с другите анонси.</p>
        </div>;
        case "scoring": return <div className={prose}>
            <p>Точките на отбора са картите, последната ръка, анонсите и белотите. Обявилият отбор <strong>изкарва</strong>, ако има <strong>повече точки</strong> от противника.</p>
            <Table head={["Резултат", "Какво се записва"]} rows={[
                ["Изкарана", "Всеки отбор — своите точки ÷ 10"],
                ["Вътре", "Противникът — всичко; обявилите — −10 (Без коз −20)"],
                ["Висяща (равни точки)", "Защитата — половината; останалото виси"],
                ["С контра / реконтра", "Печелившият — всичко ×2 / ×4; другият — кертик ×2 / ×4"]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>Точките се делят на 10 и се закръгляват (от 5 нагоре). При Всичко коз, ако и двата резултата завършват на 4, по-малкият се закръглява нагоре — 124 : 134 става 13 : 13.</li>
                <li><strong>Висящите</strong> точки отиват при победителя в следващото решаващо раздаване. С контра или реконтра виси цялото раздаване.</li>
                <li><strong>Капо</strong> (всички 8 ръце): +90 точки (Без коз +180). Отборът без нито една ръка не записва нищо и получава допълнителен кертик −10 (Без коз −20), умножен по контрата.</li>
                <li>При <strong>Без коз</strong> играч, изиграл и четирите аса, носи на отбора си <strong>+400 точки</strong>.</li>
            </ul>
            <Example title="Пример: обявена спатия вътре">
                Обявилите събират 70, противникът — 92. Противникът записва (70 + 92) ÷ 10 = <strong>16</strong>, а обявилите — <strong>−10</strong>.
            </Example>
            <Example title="Пример: висяща">
                При 106 : 106 общо 212 → 21 точки. Защитата записва <strong>10</strong>, а <strong>11</strong> висят до следващото решаващо раздаване.
            </Example>
        </div>;
        case "table": return <div className={prose}>
            <p><strong>Сваляне.</strong> Ако в началото на ръка (след първата) е сигурно, че ще вземеш всички останали ръце, при какъвто и да е ход на другите, можеш да натиснеш <strong>„Свали!“</strong>. Картите на всички се показват за 4 секунди и раздаването се довършва. Не може, докато някой държи необявен белот.</p>
            <p><strong>Време.</strong> За цепене има 15 секунди. Времето за ход избира домакинът в стаята. Ако времето изтече, се пасува или се играе първата позволена карта.</p>
            <p><strong>Ботове.</strong> Домакинът може да постави ботове на празни места и да избере трудността им — лесен или нормален. Ако играч напусне, бот заема мястото му и играта продължава; ако играч изпадне, ботът играе вместо него, докато се върне. С кода на стаята нов играч може да заеме мястото на бот по време на игра.</p>
        </div>;
    }
}

export default function RulesPage({ onHome }: { onHome: () => void }) {
    const [wide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
    const [open, setOpen] = useState<Set<SectionId>>(() => new Set(wide ? sections.map(section => section.id) : ["goal"]));
    const [active, setActive] = useState<SectionId>("goal");
    const refs = useRef(new Map<SectionId, HTMLElement>());

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    useEffect(() => {
        const observer = new IntersectionObserver(entries => {
            const visible = entries.filter(entry => entry.isIntersecting)
                .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (visible) setActive(visible.target.id.replace("rules-", "") as SectionId);
        }, { rootMargin: "-20% 0px -70% 0px" });
        refs.current.forEach(element => observer.observe(element));
        return () => observer.disconnect();
    }, []);

    function show(id: SectionId) {
        setOpen(previous => new Set(previous).add(id));
        setActive(id);
        requestAnimationFrame(() => refs.current.get(id)?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"
        }));
    }

    function toggle(id: SectionId) {
        setOpen(previous => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }

    return (
        <main className="min-h-dvh bg-felt-950 text-[#f6f4eb] selection:bg-amber-400/30">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
            <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
                <header className="flex h-20 items-center justify-between border-b border-felt-700">
                    <button type="button" onClick={onHome}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted transition hover:bg-white/5 hover:text-white">
                        <span aria-hidden="true">←</span> Всички игри
                    </button>
                    <span className="text-xl font-bold tracking-tight">Belot<span className="text-gold-500">Ruse</span></span>
                    <a href="#/belote" className="rounded-lg bg-gold-500 px-3 py-2 text-sm font-semibold text-felt-950 transition hover:bg-gold-400">Играй</a>
                </header>

                <div className="py-8 sm:py-12">
                    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold-500">Научи правилата</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">Белот по правилата на Русе</h1>
                    <p className="mt-3 max-w-2xl text-muted">Всичко, по което играта брои точките — от обявяването до последната ръка.</p>
                </div>

                <nav aria-label="Раздели" className="sticky top-0 z-10 -mx-4 mb-6 overflow-x-auto border-b border-felt-700 bg-felt-950/95 px-4 py-2 backdrop-blur [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
                    <ul className="flex gap-1.5">
                        {sections.map(section => (
                            <li key={section.id}>
                                <button type="button" onClick={() => show(section.id)} aria-current={active === section.id ? "true" : undefined}
                                    className="cursor-pointer whitespace-nowrap rounded-full border border-felt-700 px-3 py-1.5 text-xs font-medium text-muted transition aria-[current]:border-gold-500 aria-[current]:bg-gold-500/15 aria-[current]:text-gold-400">
                                    {section.title}
                                </button>
                            </li>
                        ))}
                    </ul>
                </nav>

                <div className="grid gap-10 pb-20 lg:grid-cols-[220px_1fr]">
                    <nav aria-label="Раздели" className="hidden lg:block">
                        <ol className="sticky top-6 space-y-1 border-l border-felt-700">
                            {sections.map((section, index) => (
                                <li key={section.id}>
                                    <button type="button" onClick={() => show(section.id)} aria-current={active === section.id ? "true" : undefined}
                                        className="-ml-px flex w-full cursor-pointer items-baseline gap-3 border-l-2 border-transparent py-1.5 pl-4 text-left text-sm text-muted transition hover:text-white aria-[current]:border-gold-500 aria-[current]:text-gold-400">
                                        <span className="w-4 text-xs tabular-nums opacity-60">{index + 1}</span>{section.title}
                                    </button>
                                </li>
                            ))}
                        </ol>
                    </nav>

                    <div className="min-w-0 space-y-4">
                        {sections.map((section, index) => {
                            const expanded = open.has(section.id);
                            return (
                                <section key={section.id} id={`rules-${section.id}`} aria-labelledby={`rules-${section.id}-title`}
                                    ref={element => { if (element) refs.current.set(section.id, element); else refs.current.delete(section.id); }}
                                    className="scroll-mt-16 rounded-2xl border border-felt-700 bg-felt-800/80 shadow-xl shadow-black/10 lg:scroll-mt-6">
                                    <h2 id={`rules-${section.id}-title`}>
                                        <button type="button" onClick={() => toggle(section.id)} aria-expanded={expanded}
                                            aria-controls={`rules-${section.id}-body`}
                                            className="flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left sm:px-7 sm:py-5">
                                            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold-500/15 text-sm font-bold tabular-nums text-gold-400">{index + 1}</span>
                                            <span className="flex-1 text-lg font-semibold sm:text-xl">{section.title}</span>
                                            <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 text-muted transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                                        </button>
                                    </h2>
                                    {expanded && <div id={`rules-${section.id}-body`} className="px-5 pb-6 sm:px-7 sm:pb-7 sm:pl-[4.75rem]">
                                        {content(section.id)}
                                    </div>}
                                </section>
                            );
                        })}
                    </div>
                </div>
            </div>
        </main>
    );
}
