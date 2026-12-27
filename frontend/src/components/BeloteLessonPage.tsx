import { useEffect, useRef, useState } from "react";
import { cardOf, cardScore, handAt, leaderOf, lesson, orderFrom } from "../services/beloteLesson";
import type { LessonSeat, LessonStep } from "../services/beloteLesson";
import { cardName, gameNames } from "../services/localization";
import { track } from "../services/monitoring";
import type { BiddingSnapshot, LegalActionsSnapshot } from "../types/game";
import BiddingPanel from "./BiddingPanel";
import PlayingCard from "./PlayingCard";
import SuitIcon from "./SuitIcon";
import TableFelt from "./table/TableFelt";
import PlayerAvatar from "./PlayerAvatar";
import SiteFooter from "./ui/SiteFooter";
import SiteTopbar from "./ui/SiteTopbar";
import { t } from "../services/i18n";

const seatLabels: Record<LessonSeat, string> = { South: t("Ти"), North: t("Партньор"), West: t("Противник"), East: t("Противник") };
const seatLooks: Record<Exclude<LessonSeat, "South">, { avatar: string; color: string; place: string }> = {
    North: { avatar: "owl", color: "gold", place: "left-1/2 top-2 -translate-x-1/2 sm:top-4" },
    West: { avatar: "panda", color: "slate", place: "left-1 top-1/2 -translate-y-1/2 sm:left-6" },
    East: { avatar: "cat", color: "slate", place: "right-1 top-1/2 -translate-y-1/2 sm:right-6" }
};
// Where each player's card lies in the trick, and where it comes from.
const trickSpots: Record<LessonSeat, { at: string; from: [string, string] }> = {
    South: { at: "translate(-50%, 0%)", from: ["0px", "110px"] },
    North: { at: "translate(-50%, -100%)", from: ["0px", "-90px"] },
    West: { at: "translate(-125%, -50%)", from: ["-110px", "0px"] },
    East: { at: "translate(25%, -50%)", from: ["110px", "0px"] }
};
const primary = "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-gold-500 px-7 font-bold text-felt-950 transition hover:bg-gold-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";
const secondary = "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-white/15 px-6 font-semibold transition hover:border-white/30 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";

const bidding = { currentPlayerSeat: "South" } as BiddingSnapshot;
const allBids = { availableBidActions: ["Pass", "Bid"], availableContracts: ["Clubs", "Diamonds", "Hearts", "Spades", "NoTrump", "AllTrump"] } as unknown as LegalActionsSnapshot;

function Cards({ codes, label, onPick }: { codes: string[]; label: string; onPick?: (code: string) => void }) {
    // Every card but the last takes an equal share of the row, so a full hand overlaps on phones and fans out on desktop.
    return <ul aria-label={label} className="flex w-full justify-center">
        {codes.map((code, index) => <li key={code} className={index < codes.length - 1 ? "w-0 max-w-[74px] flex-1 sm:max-w-[98px]" : "flex-none"}>
            <PlayingCard card={cardOf(code)} playable={!!onPick} onClick={onPick && (() => onPick(code))} />
        </li>)}
    </ul>;
}

function Tally() {
    const { cards, declarations, belote, total } = lesson.score;
    const rows = [[t("Карти и последна ръка"), cards[0], cards[1]], [t("Терца"), declarations, "–"], [t("Белот"), belote, "–"], [t("Общо"), total[0], total[1]]] as const;
    return <table className="mx-auto w-full max-w-sm text-sm tabular-nums">
        <thead><tr className="text-muted"><td /><th scope="col" className="pb-1.5 text-right font-medium">{t("Ние")}</th><th scope="col" className="w-16 pb-1.5 text-right font-medium">{t("Вие")}</th></tr></thead>
        <tbody>{rows.map(([label, us, them]) => <tr key={label} className="border-t border-white/10 last:font-bold last:text-gold-400">
            <th scope="row" className="py-2 text-left font-[inherit]">{label}</th><td className="text-right">{us}</td><td className="text-right">{them}</td>
        </tr>)}</tbody>
    </table>;
}

/** #/belote/learn: one prepared deal, played step by step. It needs no account, no name and no server. */
export default function BeloteLessonPage() {
    const [index, setIndex] = useState(0);
    const [played, setPlayed] = useState<string[]>([]);
    const [answer, setAnswer] = useState<{ ok: boolean; text: string } | null>(null);
    // How many of the trick's cards lie on the table once you have played.
    const [shown, setShown] = useState(0);
    const heading = useRef<HTMLHeadingElement>(null);
    const next = useRef<HTMLButtonElement>(null);

    const { steps } = lesson;
    const finished = index === steps.length;
    const step: LessonStep | undefined = steps[index];
    const playing = step?.type === "play" ? step : undefined;
    const trickNumber = steps.slice(0, index).filter(item => item.type === "play").length;
    const mine = playing ? played[trickNumber] : undefined;
    const order = playing ? orderFrom(leaderOf(index)) : [];
    const before = order.indexOf("South");
    const onTable = !playing ? [] : order.slice(0, mine ? shown : before)
        .map(seat => ({ seat, card: seat === "South" ? mine! : playing.others[seat] }));
    const settled = !!playing && !!mine && shown === 4;
    const done = settled || !!answer?.ok || step?.type === "info";

    // The other players answer one after another; at once with reduced motion.
    useEffect(() => {
        if (!mine || shown >= 4) return;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const timer = window.setTimeout(() => setShown(count => still ? 4 : count + 1), still ? 0 : 480);
        return () => window.clearTimeout(timer);
    }, [mine, shown]);
    // Keyboard and screen-reader users land on the button that goes on, then on the new step's title.
    useEffect(() => { if (done && index) next.current?.focus({ preventScroll: true }); }, [done, index]);
    const moved = useRef(false);
    useEffect(() => {
        if (moved.current) heading.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }, [index]);

    function go(to: number) {
        moved.current = true;
        if (to === 1 && index === 0) track("lesson_started");
        if (to === steps.length) track("lesson_finished");
        setAnswer(null);
        setShown(0);
        if (to === 0) setPlayed([]);
        setIndex(to);
    }
    const say = (right: string | undefined, wrong: string | undefined) => setAnswer(right ? { ok: true, text: right } : { ok: false, text: wrong ?? "" });

    function play(code: string) {
        if (!playing || mine) return;
        if (!playing.accept.includes(code)) { say(undefined, playing.wrong.find(item => item.cards.includes(code))?.text); return; }
        setAnswer(null);
        setPlayed(cards => [...cards, code]);
        setShown(before + 1);
    }

    const message = settled ? { ok: true, text: playing.right } : answer;
    const hand = handAt(index, played);
    const [us, them] = cardScore(settled ? index + 1 : index, played);
    const table = !!playing || step?.type === "bid";

    return <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-12 text-ink">
        <SiteTopbar active="belote" />
        <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-7 lg:pt-8">
            <div className="flex items-center gap-4">
                <p className="shrink-0 text-sm font-semibold">{t("Научи белот")}</p>
                <div role="progressbar" aria-label={t("Напредък в урока")} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={index}
                    className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <span className="block h-full rounded-full bg-gold-500 transition-[width] motion-reduce:transition-none" style={{ width: `${index / steps.length * 100}%` }} />
                </div>
                <p className="shrink-0 text-xs tabular-nums text-muted">{t("{value} от {length}", { value: Math.min(index + 1, steps.length), length: steps.length })}</p>
            </div>

            {finished ? <section className="mx-auto max-w-xl py-10 text-center sm:py-16">
                <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none sm:text-4xl">{t("Вече можеш да играеш белот")}</h1>
                <p className="mx-auto mt-3 max-w-md text-pretty leading-7 text-soft">{t("Знаеш как се избира коз, кога се отговаря и кога се цака, и какво носи точки.")}</p>
                <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                    <a href="#/belote?bots" className={primary}>{t("Играй с ботове")}</a>
                    <a href="#/belote/rules" className={secondary}>{t("Всички правила")}</a>
                </div>
                <button type="button" onClick={() => go(0)} className="mt-4 min-h-11 cursor-pointer px-4 text-sm font-medium text-gold-400 underline-offset-4 hover:underline">{t("Започни урока отначало")}</button>
            </section> : <div className="mt-4 grid grid-cols-1 gap-4 lg:mt-7 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-8">
                <section aria-label={t("Урок")} className="max-lg:min-h-[11.75rem] lg:pt-4">
                    <h1 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none sm:text-2xl">{step!.title}</h1>
                    {/* On phones the answer takes the place of the text, so the table below doesn't jump. */}
                    {step!.text.map((line, at) => <p key={line} className={`selectable mt-2 text-pretty text-[15px] leading-6 text-soft ${message?.ok || message && at < step!.text.length - 1 ? "max-lg:hidden" : ""}`}>{line}</p>)}
                    <div role="status" className="mt-3">
                        {message && <p className={`selectable rounded-xl border px-3.5 py-2.5 text-pretty text-sm leading-6 ${message.ok
                            ? "border-emerald-400/35 bg-emerald-400/[0.09] text-emerald-50" : "border-amber-300/35 bg-amber-300/[0.08] text-amber-50"}`}>{message.text}</p>}
                    </div>
                    {done && <button ref={next} type="button" onClick={() => go(index + 1)} className={`${primary} mt-3 w-full sm:w-auto`}>
                        {index === 0 ? t("Започни") : index === steps.length - 1 ? t("Завърши") : t("Напред")}
                    </button>}
                </section>

                {table ? <section aria-label={t("Маса")} className="min-w-0">
                    <div className={`relative isolate rounded-2xl sm:h-[400px] ${playing ? "h-[clamp(200px,calc(100dvh-27.5rem),290px)]" : "h-[270px]"}`}>
                        <TableFelt className="inset-0" bare />
                        {(["North", "West", "East"] as const).map(seat => <div key={seat} className={`absolute z-10 flex flex-col items-center gap-1 ${seatLooks[seat].place}`}>
                            <span className={`size-9 rounded-full sm:size-12 ${settled && playing.winner === seat ? "ring-2 ring-gold-400" : ""}`}><PlayerAvatar avatar={seatLooks[seat].avatar} color={seatLooks[seat].color} className="rounded-full" /></span>
                            <span className="whitespace-nowrap rounded-full bg-black/45 px-1.5 text-[10px] font-medium leading-4 sm:px-2 sm:text-xs sm:leading-5">{seatLabels[seat]}</span>
                        </div>)}
                        {playing && <p className="absolute left-3 top-2.5 z-10 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium sm:left-5 sm:top-4">
                            {t("Коз")} <SuitIcon suit={lesson.contract} className="size-3.5 text-[#ff8d9c]" /><span className="sr-only">{gameNames[lesson.contract]}</span>
                        </p>}
                        {playing && <p className="absolute right-3 top-2.5 z-10 rounded-full bg-black/45 px-2.5 py-1 text-xs tabular-nums sm:right-5 sm:top-4">
                            <span className="sr-only">{t("Точки от карти:")} </span>{t("Ние")} <b className="text-gold-400">{us}</b> {t(": {them} Вие", { them })}
                        </p>}
                        {step!.type === "bid" && <div className="absolute inset-0 z-20 grid place-items-center">
                            <BiddingPanel bidding={bidding} legalActions={allBids} yourSeat="South" busy={!!answer?.ok}
                                onBid={async (action, contract) => {
                                    if (step!.type !== "bid") return;
                                    const choice = contract ?? action;
                                    say(choice === lesson.contract ? step!.right : undefined, step!.wrong[choice]);
                                }} />
                        </div>}
                        {/* The cards are smaller than in a game, so all four fit between the players on a phone. */}
                        <ul aria-label={t("Карти на масата")} className="absolute left-1/2 top-[58%] scale-[0.8] sm:top-[54%] sm:scale-90 max-sm:[@media(max-height:730px)]:scale-[0.6]">
                            {onTable.map(({ seat, card }) => <li key={`${index}-${seat}`} aria-label={`${seatLabels[seat]}: ${cardName(cardOf(card))}`}
                                className={`trick-card-enter absolute ${settled && playing!.winner === seat ? "z-10" : ""}`} style={{ "--play-x": trickSpots[seat].from[0], "--play-y": trickSpots[seat].from[1] } as React.CSSProperties}>
                                <div style={{ transform: trickSpots[seat].at }} className={settled ? playing!.winner === seat ? "rounded-xl ring-4 ring-gold-400" : "brightness-[0.62]" : ""}>
                                    <PlayingCard card={cardOf(card)} />
                                </div>
                            </li>)}
                        </ul>
                        {playing?.announce && mine && <p className="declaration-enter absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-paper px-4 py-1 text-sm font-bold text-felt-950 shadow-lg">{playing.announce}!</p>}
                    </div>
                    <div className="mt-3 min-h-[102px] sm:min-h-[135px]"><Cards codes={hand} label={t("Твоите карти")} onPick={playing && !mine ? play : undefined} /></div>
                </section>
                : <section aria-label={t("Въпрос")} className="grid min-h-[230px] place-items-center rounded-2xl border border-white/[0.08] bg-black/20 px-4 py-8 lg:min-h-[400px]">
                    {step!.type === "info" ? <Partners />
                        : step!.type === "pick" ? <Cards codes={answer?.ok ? [step!.answer] : step!.cards} label={t("Избери карта")}
                            onPick={answer?.ok ? undefined : code => { if (step!.type === "pick") say(code === step!.answer ? step!.right : undefined, step!.wrong[code]); }} />
                        : step!.type === "choice" && <div className="grid w-full gap-7">
                            {step!.cards && <Cards codes={step!.cards} label={t("Терца купа")} />}
                            {step!.tally && <Tally />}
                            <div role="group" aria-label={t("Отговори")} className="flex justify-center gap-2 sm:gap-3">
                                {step!.options.map(option => <button key={option.label} type="button" disabled={!!answer?.ok} onClick={() => say(option.right, option.wrong)}
                                    className={`${secondary} min-w-20 max-sm:px-3 text-lg tabular-nums disabled:cursor-default ${answer?.ok ? option.right ? "border-gold-500 bg-gold-500/15 text-gold-400" : "opacity-40" : ""}`}>{option.label}</button>)}
                            </div>
                        </div>}
                </section>}
            </div>}
            <SiteFooter />
        </div>
    </main>;
}

/** The table from above: your team in gold, the other in grey. */
function Partners() {
    const seat = (id: LessonSeat, place: string) => <span className={`absolute rounded-full px-3 py-1.5 text-sm font-semibold ${place} ${id === "South" || id === "North"
        ? "bg-gold-500 text-felt-950" : "bg-[#33433b] text-ink"}`}>{seatLabels[id]}</span>;
    return <div className="relative h-52 w-full max-w-xs">
        <span aria-hidden="true" className="absolute inset-x-10 inset-y-4 rounded-[50%] border-8 border-[#241f19] bg-[radial-gradient(ellipse_at_center,var(--felt-light),var(--felt-dark))]" />
        {seat("North", "left-1/2 top-0 -translate-x-1/2")}
        {seat("West", "left-0 top-1/2 -translate-y-1/2")}
        {seat("East", "right-0 top-1/2 -translate-y-1/2")}
        {seat("South", "bottom-0 left-1/2 -translate-x-1/2")}
    </div>;
}
