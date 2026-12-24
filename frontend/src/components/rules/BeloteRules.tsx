import type { ReactNode } from "react";
import SuitIcon from "../SuitIcon";
import RulesLayout from "./RulesLayout";
import { rulesPages } from "../../services/rulesPages";
import { Example, Fact, Fan, Prose, Questions, Table } from "./RulesParts";
import { noTrumpCapotPoints, ruleSetScoring } from "../../services/ruleSets";

// Every number here mirrors the game engine (CardPointValues, CardRules, PlayRules,
// BiddingService, AnnouncementService, RuseScoringOptions and RuseScoringRules). The Classic
// differences come from services/ruleSets.ts, which a test checks against RuleSets.cs.

const sections = [
    { id: "goal", title: "Цел и отбори" },
    { id: "deal", title: "Цепене и раздаване" },
    { id: "bidding", title: "Обявяване" },
    { id: "cards", title: "Сила и точки на картите" },
    { id: "play", title: "Игра на ръцете" },
    { id: "declarations", title: "Анонси и белот" },
    { id: "scoring", title: "Точкуване" },
    { id: "classic", title: "Класически правила — разлики" },
    { id: "house", title: "Настройки на правилата" },
    { id: "table", title: "Сваляне, време и ботове" },
    { id: "faq", title: "Чести въпроси" }
] as const;

const questions = [
    { q: "Русенски, класически или персонализирани правила?", a: "Русенските са с кертик, капо 44 : 0 в Без коз и 400 точки за четири аса. Класическите са без кертик и без четирите аса, а капото в Без коз е 35 : 0. При персонализираните домакинът сменя всяко от трите поотделно." },
    { q: "По кои правила е бързата игра?", a: "Винаги по русенски." },
    { q: "Влизат ли мачовете в рейтинга?", a: "Да, ако мачът е започнал без ботове и правилата са русенски или класически, без промени. Рейтинг имат само играчите с профил." },
    { q: "Какво става, ако някой напусне?", a: "Бот заема мястото му и играта продължава. Който е напуснал, получава загуба. За останалите победата се брои, а загубата не. Нов играч може да смени бота с кода на стаята." }
];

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

function content(id: SectionId): ReactNode {
    switch (id) {
        case "goal": return <Prose>
            <p>Играят <strong>четирима</strong> в два отбора. Партньорите седят един срещу друг. Използват се <strong>32 карти</strong> — от седмица до асо във всяка боя.</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="151" label="точки за победа" />
                <Fact value="32" label="карти" />
                <Fact value="8" label="ръце на раздаване" />
            </div>
            <p>Мачът печели отборът, който първи събере <strong>151 точки</strong> и е <strong>пред</strong> противника. При равенство се играе още. Мачът не може да приключи с <strong>висящо раздаване</strong> или с <strong>капо</strong> — след тях винаги следва ново раздаване.</p>
        </Prose>;
        case "deal": return <Prose>
            <p>Играе се <strong>обратно на часовниковата стрелка</strong>. Раздаващият се сменя всяко раздаване.</p>
            <p>Играчът <strong>преди</strong> раздаващия цепи тестето, като избере карта. Има 15 секунди — иначе тестето се цепи на случайно място.</p>
            <p>Всеки получава <strong>5 карти</strong> (3 + 2), следва обявяването, а след него още <strong>3 карти</strong> — общо 8. Първи обявява и първи играе играчът <strong>след</strong> раздаващия.</p>
        </Prose>;
        case "bidding": return <Prose>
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
        </Prose>;
        case "cards": return <Prose>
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
        </Prose>;
        case "play": return <Prose>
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
        </Prose>;
        case "declarations": return <Prose>
            <p>Анонсите се обявяват с <strong>първата ти карта</strong> в раздаването. При <strong>Без коз няма анонси и белот</strong> — може да се обяви само <strong>каре аса</strong> (виж „Точкуване“).</p>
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
        </Prose>;
        case "scoring": return <Prose>
            <p>Точките на отбора са картите, последната ръка, анонсите и белотите. Обявилият отбор <strong>изкарва</strong>, ако има <strong>повече точки</strong> от противника.</p>
            <Table head={["Резултат", "Какво се записва"]} rows={[
                ["Изкарана", "Всеки отбор — своите точки ÷ 10"],
                ["Вътре", "Противникът — всичко; обявилите — −10 (Без коз −20)"],
                ["Висяща (равни точки)", "Защитата — половината; останалото виси"],
                ["С контра / реконтра", "Печелившият — всичко ×2 / ×4; другият — кертик ×2 / ×4"]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>Точките се делят на 10 и се закръгляват (от 5 нагоре). При Всичко коз, ако и двата резултата завършват на 4, по-малкият се закръглява нагоре — 124 : 134 става 13 : 13. При игра на боя, ако и двата резултата завършват на 5 или повече, нагоре се закръглява само този с по-голямата последна цифра — 65 : 97 става 6 : 10 (при равни цифри — по-малкият резултат).</li>
                <li><strong>Висящите</strong> точки отиват при победителя в следващото решаващо раздаване. С контра или реконтра виси цялото раздаване.</li>
                <li><strong>Капо</strong> (всички 8 ръце): +90 точки (Без коз +180). Отборът без нито една ръка не записва нищо и получава допълнителен кертик −10 (Без коз −20), умножен по контрата.</li>
                <li>При <strong>Без коз</strong> играч, изиграл и четирите аса, носи на отбора си <strong>+400 точки</strong>. Може да го обяви като каре с първата си карта, но 400-те точки се записват и без обявяване.</li>
            </ul>
            <Example title="Пример: обявена спатия вътре">
                Обявилите събират 70, противникът — 92. Противникът записва (70 + 92) ÷ 10 = <strong>16</strong>, а обявилите — <strong>−10</strong>.
            </Example>
            <Example title="Пример: висяща">
                При 106 : 106 общо 212 → 21 точки. Защитата записва <strong>10</strong>, а <strong>11</strong> висят до следващото решаващо раздаване.
            </Example>
        </Prose>;
        case "classic": {
            const ruse = ruleSetScoring.ruse;
            const classic = ruleSetScoring.classic;
            const minus = (value: number) => value ? `−${value}` : "няма";
            return <Prose>
                <p>Домакинът избира правилата в стаята, преди играта да започне: <strong>русенски</strong> или <strong>класически</strong>. Обявяването, играта на ръцете, анонсите извън Без коз, закръглянето, висящите точки и целта от 151 са еднакви. Бързата игра е винаги по русенски правила.</p>
                <Table head={["", "Русенски", "Класически"]} rows={[
                    ["Кертик при вътре", minus(ruse.failedKertik), minus(classic.failedKertik)],
                    ["Кертик при вътре в Без коз", minus(ruse.failedNoTrumpKertik), minus(classic.failedNoTrumpKertik)],
                    ["Кертик при контра / реконтра", "×2 / ×4", "няма"],
                    ["Допълнителен кертик при капо", minus(ruse.capotKertik), minus(classic.capotKertik)],
                    ["Капо в Без коз", `+${ruse.noTrumpCapotBonus} (${noTrumpCapotPoints("ruse")} : 0)`, `+${classic.noTrumpCapotBonus} (${noTrumpCapotPoints("classic")} : 0)`],
                    ["Четири аса в Без коз", `+${ruse.fourAcesNoTrump}`, "не се броят"]
                ]} />
                <p>С класическите правила в Без коз няма никакви анонси. Отборът без нито една ръка пак не записва нищо.</p>
                <Example title="Пример: обявена спатия вътре, класически">
                    Обявилите събират 70, противникът — 92. Противникът записва (70 + 92) ÷ 10 = <strong>16</strong>, а обявилите — <strong>0</strong>.
                </Example>
            </Prose>;
        }
        case "house": return <Prose>
            <p>Всеки град и всяка компания играят малко по-различно. След като избере русенски или класически правила, домакинът може да промени поотделно три правила в „Настройки на правилата“:</p>
            <ul className="list-disc space-y-1 pl-5">
                <li><strong>Кертик</strong> — включен или изключен. Изключен означава без наказание за „вътре“ и за капо, както в класическите правила.</li>
                <li><strong>Четири аса в Без коз</strong> — броят ли се (+{ruleSetScoring.ruse.fourAcesNoTrump}) или не.</li>
                <li><strong>Капо в Без коз</strong> — {noTrumpCapotPoints("ruse")} : 0 или {noTrumpCapotPoints("classic")} : 0.</li>
            </ul>
            <p>Всичко останало остава по избраните правила. Маса с променено правило е отбелязана като <strong>„Персонализирани“</strong>; мачовете на нея се пазят в историята, но не влизат в рейтинга. Бързата игра е винаги по русенски правила.</p>
        </Prose>;
        case "table": return <Prose>
            <p><strong>Сваляне.</strong> Ако в началото на ръка (след първата) е сигурно, че ще вземеш всички останали ръце, при какъвто и да е ход на другите, можеш да натиснеш <strong>„Свали!“</strong>. Картите на всички се показват за 4 секунди и раздаването се довършва. Не може, докато някой държи необявен белот.</p>
            <p><strong>Време.</strong> За цепене има 15 секунди. Времето за ход избира домакинът в стаята. Ако времето изтече, се пасува или се играе първата позволена карта.</p>
            <p><strong>Ботове.</strong> Домакинът може да постави ботове на празни места и да избере трудността им — лесен, нормален или труден. Трудният проиграва повече варианти за всяка карта и преценява ръката като истинското точкуване — изкарана или „вътре“. Ако играч напусне, бот заема мястото му и играта продължава, а за напусналия тя е загуба; ако играч изпадне, ботът играе вместо него, докато се върне. С кода на стаята нов играч може да заеме мястото на бот по време на игра.</p>
        </Prose>;
        case "faq": return <Questions items={questions} />;
    }
}


export default function BeloteRules({ topbar, staticPage }: { topbar?: ReactNode; staticPage?: boolean }) {
    return <RulesLayout sections={sections} render={content} topbar={topbar} staticPage={staticPage} section="belote"
        playLabel="Играй белот онлайн" playHref="/#/belote"
        extra={<p className="mt-3 text-sm text-soft">Не си играл досега? <a href="/#/belote/learn" className="font-medium text-gold-400 underline underline-offset-4">Започни с краткия урок</a>.</p>} pageHref={rulesPages.belote.path}
        title="Правила на белота" intro="Всичко, по което играта брои точките — от обявяването до последната ръка. Описани са русенските правила; класическите се различават само в точкуването." />;
}
