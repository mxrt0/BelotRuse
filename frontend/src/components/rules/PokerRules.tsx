import type { ReactNode } from "react";
import PokerCard from "../poker/PokerCard";
import RulesLayout from "./RulesLayout";
import { rulesPages } from "../../services/rulesPages";
import { Example, Fact, Prose, Questions, Table } from "./RulesParts";

// Every rule here mirrors the poker engine (PokerGame, PokerHandEvaluator) and PokerRooms.

const sections = [
    { id: "goal", title: "Цел и маса" },
    { id: "blinds", title: "Дилър и blinds" },
    { id: "ante", title: "Игра с вход" },
    { id: "streets", title: "Ход на ръката" },
    { id: "actions", title: "Действия" },
    { id: "hands", title: "Комбинации" },
    { id: "pots", title: "Пот и разделяне" },
    { id: "room", title: "Стая, време и ботове" },
    { id: "faq", title: "Чести въпроси" }
] as const;

const questions = [
    { q: "Играе ли се с истински пари?", a: "Не. Чиповете важат само за текущата игра, не се купуват и не се обменят." },
    { q: "Каква е разликата между Texas Hold’em и Ante?", a: "В Texas Hold’em двама играчи плащат blinds преди раздаването. В Ante няма blinds: всички плащат един и същ вход." },
    { q: "Колко души могат да играят?", a: "От двама до шестима. Празните места може да заемат ботове." },
    { q: "Как се печели?", a: "Който остане последен с чипове. Щом някой отпадне, blinds или входът се удвояват." }
];

type SectionId = typeof sections[number]["id"];
type Card = { rank: string; suit: string };

const c = (rank: string, suit: string): Card => ({ rank, suit });

// Strongest first, with an example five-card hand for each.
const hands: { name: string; description: string; cards: Card[] }[] = [
    { name: "Royal flush", description: "10, J, Q, K и A от една боя — най-силната ръка", cards: [c("Ten", "Spades"), c("Jack", "Spades"), c("Queen", "Spades"), c("King", "Spades"), c("Ace", "Spades")] },
    { name: "Straight flush", description: "пет поредни карти от една боя", cards: [c("Five", "Hearts"), c("Six", "Hearts"), c("Seven", "Hearts"), c("Eight", "Hearts"), c("Nine", "Hearts")] },
    { name: "Four of a kind", description: "четири еднакви карти (каре)", cards: [c("Queen", "Clubs"), c("Queen", "Diamonds"), c("Queen", "Hearts"), c("Queen", "Spades"), c("Three", "Clubs")] },
    { name: "Full house", description: "три еднакви плюс чифт", cards: [c("Ten", "Clubs"), c("Ten", "Hearts"), c("Ten", "Spades"), c("Four", "Diamonds"), c("Four", "Clubs")] },
    { name: "Flush", description: "пет карти от една боя, не поредни", cards: [c("Two", "Diamonds"), c("Six", "Diamonds"), c("Nine", "Diamonds"), c("Jack", "Diamonds"), c("King", "Diamonds")] },
    { name: "Straight", description: "пет поредни карти от различни бои", cards: [c("Six", "Clubs"), c("Seven", "Hearts"), c("Eight", "Spades"), c("Nine", "Diamonds"), c("Ten", "Clubs")] },
    { name: "Three of a kind", description: "три еднакви карти", cards: [c("Eight", "Clubs"), c("Eight", "Hearts"), c("Eight", "Spades"), c("King", "Diamonds"), c("Two", "Clubs")] },
    { name: "Two pair", description: "два различни чифта", cards: [c("Jack", "Clubs"), c("Jack", "Diamonds"), c("Five", "Hearts"), c("Five", "Spades"), c("Ace", "Clubs")] },
    { name: "Pair", description: "две еднакви карти", cards: [c("Ace", "Hearts"), c("Ace", "Spades"), c("Nine", "Clubs"), c("Six", "Diamonds"), c("Three", "Hearts")] },
    { name: "High card", description: "нищо от горните — решава най-високата карта", cards: [c("King", "Clubs"), c("Jack", "Hearts"), c("Eight", "Diamonds"), c("Five", "Spades"), c("Two", "Clubs")] }
];

function CardRow({ cards, size = "small" }: { cards: Card[]; size?: "small" | "large" }) {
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

function Term({ children }: { children: ReactNode }) {
    return <span lang="en" className="rounded bg-gold-500/15 px-1.5 py-0.5 font-semibold text-gold-400">{children}</span>;
}

function content(id: SectionId): ReactNode {
    switch (id) {
        case "goal": return <Prose>
            <p>Играе се <strong>Texas Hold’em</strong> с blinds или <strong>с вход</strong> — домакинът избира в стаята. На масата сядат от <strong>двама до шестима</strong> играчи, всеки с еднакъв брой начални чипове.</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="2–6" label="играчи" />
                <Fact value="2" label="лични карти" />
                <Fact value="5" label="общи карти" />
            </div>
            <p>Всеки получава <strong>две лични карти</strong>, които вижда само той. На масата постепенно се откриват <strong>пет общи карти</strong>. Ръката ти е най-добрата петица от тези седем карти.</p>
            <p>Играч без чипове <strong>отпада</strong>. Печели този, който остане последен с чипове.</p>
        </Prose>;
        case "blinds": return <Prose>
            <p>Бутонът на <strong>дилъра</strong> (D) се мести с едно място след всяка ръка. Двамата след него плащат задължителни залози, преди да видят картите:</p>
            <ul className="list-disc space-y-2 pl-5">
                <li><Term>Small blind</Term> — играчът след дилъра.</li>
                <li><Term>Big blind</Term> — следващият играч, двойно повече от small blind.</li>
                <li>Когато са останали двама, дилърът плаща small blind.</li>
            </ul>
            <p><strong>Blinds растат.</strong> Всеки път, когато играч отпадне, те се <strong>удвояват</strong>. Когато останат двама, се удвояват и на <strong>всеки 3 минути</strong>. Новите blinds важат от следващата ръка — никога по средата на ръка.</p>
            <Example title="Пример с шестима и small blind 25">
                Започва се с 25 / 50. След първото отпадане — 50 / 100, след второто — 100 / 200. Когато останат двама, броячът тръгва и на всеки 3 минути blinds се удвояват отново.
            </Example>
        </Prose>;
        case "ante": return <Prose>
            <p>В играта с вход (опцията <Term>Ante</Term> в стаята) няма blinds. Когато се раздават картите, <strong>всеки играч плаща един и същ вход</strong> направо в пота. Който няма достатъчно, плаща каквото има и е <Term>All-in</Term>.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>Бутонът на дилъра се мести с едно място след всяка ръка. Първи действа играчът след дилъра — и на <Term>Preflop</Term>, и след това.</li>
                <li>Входът не е залог за доплащане, затова на <Term>Preflop</Term> можеш да <Term>Check</Term>-неш. Най-малкият залог е <strong>двоен вход</strong>.</li>
                <li>След входа ръката продължава като обикновен Hold’em: същите кръгове, действия и комбинации.</li>
                <li><strong>Входът расте</strong> като blinds: удвоява се при всяко отпадане, а когато останат двама — на всеки 3 минути, от следващата ръка.</li>
            </ul>
            <Example title="Пример с шестима, по 200 чипа и вход 5">
                Всеки плаща 5 и потът започва от 30. Най-малкият залог е 10. След първото отпадане входът става 10, после 20.
            </Example>
        </Prose>;
        case "streets": return <Prose>
            <p>Ръката минава през четири кръга залагане. Във всеки кръг всеки по ред действа, докато всички останали са сложили еднакъв залог.</p>
            <Table head={["Кръг", "Какво се случва"]} rows={[
                [<Term>Preflop</Term>, "Раздават се личните карти. Първи действа играчът след big blind (в играта с вход — след дилъра)."],
                [<Term>Flop</Term>, "Откриват се три общи карти."],
                [<Term>Turn</Term>, "Открива се четвърта обща карта."],
                [<Term>River</Term>, "Открива се петата обща карта."],
                [<Term>Showdown</Term>, "Останалите играчи показват картите си. Печели най-добрата петица."]
            ]} />
            <p>След <Term>Preflop</Term> първи действа първият останал играч след дилъра. Ако всички освен един се откажат, той взема пота веднага, без да показва карти.</p>
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-felt-700 bg-felt-900/70 p-4">
                <div>
                    <p className="mb-1.5 text-xs text-muted">Твоите карти</p>
                    <CardRow size="large" cards={[c("Ace", "Hearts"), c("King", "Hearts")]} />
                </div>
                <div>
                    <p className="mb-1.5 text-xs text-muted">Общи карти</p>
                    <CardRow size="large" cards={[c("Queen", "Hearts"), c("Jack", "Hearts"), c("Two", "Clubs"), c("Ten", "Hearts"), c("Seven", "Spades")]} />
                </div>
                <p className="basis-full text-sm text-slate-200">A и K купа с Q, J и 10 купа на масата правят <strong>Royal flush</strong>.</p>
            </div>
        </Prose>;
        case "actions": return <Prose>
            <p>Когато си на ход, бутоните долу показват какво можеш да направиш:</p>
            <Table head={["Действие", "Значение"]} rows={[
                [<Term>Fold</Term>, "Отказваш се от ръката и губиш вече заложеното."],
                [<Term>Check</Term>, "Продължаваш без залог — само ако няма какво да доплащаш."],
                [<Term>Call</Term>, "Доплащаш до най-високия залог в кръга."],
                [<Term>Bet</Term>, "Първият залог в кръг, в който още никой не е заложил."],
                [<Term>Raise</Term>, "Качваш над текущия залог."],
                [<Term>All-in</Term>, "Залагаш всичките си чипове."]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>Най-малкият залог е колкото big blind (в играта с вход — двоен вход). Всяко качване трябва да е поне колкото предишното качване в кръга. Ако не стигат чиповете, винаги можеш да играеш <Term>All-in</Term>.</li>
                <li>Сумата избираш с чиповете (<strong>+25, +50…</strong>, според blinds), с бутоните <strong>−</strong> и <strong>+</strong> или с бързите избори <strong>Мин</strong>, <strong>½ пот</strong>, <strong>Пот</strong> и <Term>All-in</Term>.</li>
            </ul>
        </Prose>;
        case "hands": return <Prose>
            <p>От най-силната към най-слабата. При еднаква комбинация решават по-високите карти в нея, а после останалите карти от петицата.</p>
            <ol className="divide-y divide-felt-700 overflow-hidden rounded-xl border border-felt-700">
                {hands.map((hand, index) => (
                    <li key={hand.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-felt-900/40 px-4 py-3">
                        <span className="flex min-w-0 items-baseline gap-3">
                            <span className="w-5 shrink-0 text-xs tabular-nums text-muted">{index + 1}</span>
                            <span>
                                <span lang="en" className="block font-semibold text-white">{hand.name}</span>
                                <span className="block text-sm text-muted">{hand.description}</span>
                            </span>
                        </span>
                        <CardRow cards={hand.cards} />
                    </li>
                ))}
            </ol>
            <p className="text-sm text-muted">Асото е най-високата карта, но може да е и най-ниската в поредица: A-2-3-4-5 е най-слабият <span lang="en">Straight</span>.</p>
        </Prose>;
        case "pots": return <Prose>
            <p>Всички залози отиват в <strong>пота</strong>. На <Term>Showdown</Term> го взема играчът с най-добрата петица от своите две и петте общи карти. Може да не използва нито една от личните си карти.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>При <strong>равни ръце</strong> потът се дели поравно. Ако остане чип, той отива при първия от печелившите след дилъра.</li>
                <li>Играч, който е <Term>All-in</Term>, може да спечели само толкова от всеки противник, колкото е заложил. Остатъкът образува <strong>страничен пот</strong>, за който играят само другите.</li>
            </ul>
            <Example title="Пример за страничен пот">
                Ана е <span lang="en">all-in</span> със 100. Борис и Вики залагат по 300. Основният пот е 300 (по 100 от тримата) и в него играят и тримата. Страничният пот е 400 и в него играят само Борис и Вики.
            </Example>
        </Prose>;
        case "room": return <Prose>
            <p><strong>Стая.</strong> Домакинът създава стаята и дава кода ѝ на останалите. Преди играта той избира варианта (<Term>Texas Hold’em</Term> или <Term>Ante</Term> — с вход), началните чипове и <Term>Small blind</Term> или входа, и може да сложи ботове на свободните места.</p>
            <p><strong>Време.</strong> За всеки ход има 30 секунди. Ако времето изтече, играта прави <Term>Check</Term>, ако може, иначе <Term>Fold</Term>.</p>
            <p><strong>Напускане.</strong> Който напусне по време на игра, се отказва от текущата ръка и отпада. Ако домакинът напусне, друг играч поема стаята.</p>
            <p><strong>Край.</strong> Когато остане един играч с чипове, играта свършва. Ако всички натиснат „Реванш“, започва нова със същите чипове и залози.</p>
        </Prose>;
        case "faq": return <Questions items={questions} />;
    }
}


export default function PokerRules({ topbar, staticPage }: { topbar?: ReactNode; staticPage?: boolean }) {
    return <RulesLayout sections={sections} render={content} topbar={topbar} staticPage={staticPage} section="poker"
        playLabel="Играй покер онлайн" playHref="/#/poker" pageHref={rulesPages.poker.path}
        title="Покер: Texas Hold’em" intro="Правилата, по които играе масата — от blinds и входа до разделянето на пота." />;
}
