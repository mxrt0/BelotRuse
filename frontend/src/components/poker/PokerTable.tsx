import { useEffect, useRef, useState } from "react";
import { useTurnFocus } from "../../hooks/useTurnFocus";
import type { CSSProperties, ReactNode } from "react";
import type { PokerSnapshot } from "../../types/poker";
import PokerCard from "./PokerCard";
import SuitIcon from "../SuitIcon";
import CardBack from "../CardBack";
import PlayerAvatar from "../PlayerAvatar";
import MatchEnd from "../ui/MatchEnd";
import { usePokerMotion } from "../../hooks/usePokerMotion";
import { useSettled } from "../../hooks/useSettled";
import { cardRankLabels } from "../../services/localization";
import { betChips, clampBet, potBet, stepBet } from "../../services/betting";
import { t } from "../../services/i18n";

// `wide` is the desktop height: cards lie beside a seat there, not above it, so seats sit nearer the rim.
const positions = [
    { left: 50, top: 90, wide: 87 }, { left: 14, top: 82, wide: 73 }, { left: 14, top: 29, wide: 25 },
    { left: 50, top: 26, wide: 14 }, { left: 86, top: 29, wide: 25 }, { left: 86, top: 82, wide: 73 }
];
const seatLayouts: Record<number, number[]> = {
    2: [0, 3], 3: [0, 2, 4], 4: [0, 2, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5]
};
const phaseNames: Record<string, string> = { Preflop: "Preflop", Flop: "Flop", Turn: "Turn", River: "River", Results: "Showdown", Complete: t("Край на играта") };
const number = (value: number) => value.toLocaleString("en-US");

const actionLabels: Record<string, string> = { Ante: t("Вход##ante") };
const chipColors = ["bg-[#e9e3d6] text-[#2a2420] border-[#a79f90]", "bg-[#b8323f] text-white border-[#e9a2aa]",
    "bg-[#2d6a4f] text-white border-[#93c9ae]", "bg-[#1f2b44] text-white border-[#8ea2c8]"];

function PokerActions({ state, disabled, onAct }: {
    state: PokerSnapshot; disabled: boolean; onAct: (action: string, amount?: number) => Promise<void>;
}) {
    const limits = { minimum: Math.min(state.minimumRaiseTo, state.maximumRaiseTo), maximum: state.maximumRaiseTo, smallBlind: state.smallBlind };
    const [amount, setAmount] = useState(limits.minimum);
    const you = state.players.find(player => player.seat === state.yourSeat);
    const validRaise = Number.isSafeInteger(amount) && amount >= limits.minimum && amount <= limits.maximum;
    const allIn = amount >= limits.maximum;
    const callingAllIn = state.toCall > 0 && state.toCall === you?.chips;
    const callLabel = state.toCall > 0 ? `${callingAllIn ? "All-in" : "Call"} ${number(state.toCall)}` : "Check";
    const opening = state.players.every(player => player.bet === 0);
    const raiseLabel = allIn ? "All-in" : opening ? "Bet" : "Raise";
    const choose = (value: number) => setAmount(clampBet(value, limits));
    const actionButton = "min-h-11 cursor-pointer rounded-xl px-2 py-2 text-sm font-semibold disabled:cursor-default disabled:opacity-40";
    const quick = "min-h-9 flex-1 cursor-pointer rounded-xl border border-gold-500/30 px-1 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40 aria-pressed:border-gold-500 aria-pressed:bg-gold-500/15";
    const quickBets = [
        { label: t("Мин"), value: limits.minimum },
        { label: t("½ пот"), value: potBet(0.5, state.pot, state.toCall, you?.bet ?? 0, limits) },
        { label: t("Пот"), value: potBet(1, state.pot, state.toCall, you?.bet ?? 0, limits) },
        { label: "All-in", value: limits.maximum }
    ];
    const panel = useRef<HTMLDivElement>(null);
    useTurnFocus(panel, !disabled);
    return (
        <div ref={panel} role="group" tabIndex={-1} aria-label={t("Твоят ход")} className="outline-none [@media(min-height:760px)]:sticky bottom-0 z-30 mx-auto mt-3 max-w-xl rounded-xl border border-gold-500/60 bg-[#1c2020] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_24px_#0008]">
            <div className="grid grid-cols-3 gap-2">
                <button type="button" disabled={disabled} onClick={() => void onAct("Fold")}
                    className={`${actionButton} border border-red-300/25 bg-[#38272a] text-red-200`}>Fold</button>
                <button type="button" disabled={disabled} onClick={() => void onAct(state.toCall > 0 ? "Call" : "Check")}
                    className={`${actionButton} bg-gold-500 text-felt-950`}>{callLabel}</button>
                <button type="button" disabled={disabled || !state.canRaise || !validRaise} onClick={() => void onAct("Raise", amount)}
                    className={`${actionButton} border border-gold-500/60 bg-[#47382d] text-gold-400`}>
                    {raiseLabel}{state.canRaise && <span className="ml-1 tabular-nums">{number(amount)}</span>}
                </button>
            </div>
            {state.canRaise && <div className="mt-2.5 space-y-2">
                <p className="sr-only" aria-live="polite">{opening ? t("Залог") : t("Raise до")} {number(amount)}</p>
                <div role="group" aria-label={t("Избери сума")} className="flex items-center justify-between gap-1.5">
                    <button type="button" aria-label={t("По-малко")} disabled={disabled || amount <= limits.minimum}
                        onClick={() => choose(stepBet(amount, -1, limits))} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-gold-500/40 text-2xl leading-none text-gold-400 disabled:opacity-30">−</button>
                    {betChips(state.smallBlind).map((chip, index) => (
                        <button key={chip} type="button" disabled={disabled || allIn} aria-label={t("Добави {number}", { number: number(chip) })}
                            onClick={() => choose(amount + chip)}
                            className={`grid size-11 cursor-pointer place-items-center rounded-full border-[3px] border-dashed text-[11px] font-bold tabular-nums shadow-[0_2px_0_#0006] transition active:translate-y-px disabled:opacity-30 ${chipColors[index]}`}>
                            +{chip >= 10000 ? `${chip / 1000}k` : chip}
                        </button>
                    ))}
                    <button type="button" aria-label={t("Повече")} disabled={disabled || allIn}
                        onClick={() => choose(stepBet(amount, 1, limits))} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-gold-500/40 text-2xl leading-none text-gold-400 disabled:opacity-30">+</button>
                </div>
                <div className="flex gap-1.5">
                    {quickBets.map(bet => <button key={bet.label} type="button" disabled={disabled} aria-pressed={amount === bet.value}
                        onClick={() => choose(bet.value)} className={quick}>{bet.label}</button>)}
                </div>
            </div>}
        </div>
    );
}
/** The delay is fixed on arrival, or a later change would replay it. */
function BoardCard({ delay, children }: { delay: number; children: ReactNode }) {
    const [animationDelay] = useState(`${Math.max(0, delay)}ms`);
    return <div className="poker-card-enter h-full" style={{ animationDelay }}>{children}</div>;
}

export default function PokerTable({ state, disabled, onAct, onReturn, onRematch }: {
    state: PokerSnapshot;
    disabled: boolean;
    onAct: (action: string, amount?: number) => Promise<void>;
    onReturn: () => Promise<void>;
    onRematch: () => Promise<void>;
}) {
    const [remaining, setRemaining] = useState(1);
    const [blindSeconds, setBlindSeconds] = useState(0);
    const [selectedWinner, setSelectedWinner] = useState<number | null>(null);
    useEffect(() => {
        if (!state.nextBlindUtc) return;
        const duration = Date.parse(state.nextBlindUtc) - Date.parse(state.serverTimeUtc);
        const start = performance.now();
        const update = () => setBlindSeconds(Math.max(0, Math.ceil((duration - performance.now() + start) / 1000)));
        update();
        const timer = window.setInterval(update, 1000);
        return () => window.clearInterval(timer);
    }, [state.nextBlindUtc, state.serverTimeUtc]);
    useEffect(() => {
        if (!state.deadlineUtc) return;
        const duration = Date.parse(state.deadlineUtc) - Date.parse(state.serverTimeUtc);
        const start = performance.now();
        const timer = window.setInterval(() => {
            setRemaining(Math.max(0, (duration - (performance.now() - start)) / 30000));
        }, 100);
        return () => window.clearInterval(timer);
    }, [state.deadlineUtc, state.serverTimeUtc]);
    // Cards that come together (the flop, or the rest of the board after an all-in) land one after another.
    const boardKey = `${state.handNumber}:${state.board.length}`;
    const [board, setBoard] = useState({ key: boardKey, hand: state.handNumber, count: state.board.length, shown: state.board.length });
    if (board.key !== boardKey) setBoard({ key: boardKey, hand: state.handNumber, count: state.board.length, shown: board.hand === state.handNumber ? board.count : 0 });
    const shownBoard = board.shown;
    const results = state.phase === "Results" || state.phase === "Complete";
    const ante = state.variant === "Ante";
    const yourTurn = state.actorSeat === state.yourSeat && !results;
    const actor = state.players.find(player => player.seat === state.actorSeat);
    // Spectators (seat -1) have no seat of their own; they see the table from seat 0.
    const you = state.players.find(player => player.seat === state.yourSeat);
    const anchor = state.yourSeat < 0 ? 0 : state.yourSeat;
    const table = useRef<HTMLElement>(null);
    usePokerMotion(table, state);
    const end = useSettled(state.phase === "Complete", 3000);
    const champion = state.players.find(player => player.chips > 0);
    const winners = state.players.filter(player => player.won > 0);
    const focusedWinner = winners.find(player => player.seat === selectedWinner) ?? winners[0];
    const winningCards = results ? focusedWinner?.bestHand ?? [] : [];
    const isWinningCard = (card: { rank: string; suit: string }) => winningCards.some(best => best.rank === card.rank && best.suit === card.suit);
    const makesCombination = (card: { rank: string; suit: string }) => focusedWinner?.combinationCards.some(best => best.rank === card.rank && best.suit === card.suit);
    const seatedPlayers = [...state.players].sort((left, right) =>
        (left.seat - anchor + 6) % 6 - (right.seat - anchor + 6) % 6);

    return (
        <>
            {/* The entry-bet game keeps the table bare; its rules are summed up in the lobby. */}
            {!ante && <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-soft lg:mx-auto lg:max-w-5xl 2xl:max-w-6xl">
                <span>{phaseNames[state.phase]} · #{state.handNumber}</span>
                <span>Blinds {number(state.smallBlind)} / {number(state.bigBlind)}</span>
                {state.phase !== "Complete" && state.nextSmallBlind > state.smallBlind && <span className="w-full text-right text-[10px] text-gold-500">{t("Ниво {blindLevel} · Следващи {number}/{number2} {word}", { blindLevel: state.blindLevel, number: number(state.nextSmallBlind), number2: number(state.nextSmallBlind * 2), word: !state.nextBlindUtc ? t("при отпадане на играч") : blindSeconds > 0 ? t("след {value}:{value2}", { value: Math.floor(blindSeconds / 60), value2: String(blindSeconds % 60).padStart(2, "0") }) : t("от следващата ръка") })}</span>}
            </div>}
            <section ref={table} aria-label={t("Покер маса")} className="relative h-[clamp(460px,calc(100dvh-340px),560px)] overflow-hidden rounded-2xl border border-white/10 bg-[#171a19] sm:min-h-[520px] lg:mx-auto lg:h-[clamp(415px,calc(100dvh-302px),760px)] lg:min-h-0 lg:max-w-5xl 2xl:max-w-6xl lg:overflow-visible lg:border-0 lg:bg-transparent">
                <div className="pointer-events-none absolute inset-x-7 inset-y-7 rounded-[48%] border-[7px] border-[var(--felt-dark)] bg-[radial-gradient(ellipse_at_center,var(--felt-light)_0%,var(--felt-mid)_55%,var(--felt-dark)_100%)] shadow-[inset_0_0_45px_#000a,0_8px_20px_#0005] ring-1 ring-gold-500/40 sm:inset-x-12 sm:rounded-[42%] lg:inset-x-2 lg:bottom-9 lg:top-7 lg:rounded-full lg:border-[11px] lg:border-[#1b1815]" />
                <div className="absolute inset-x-0 top-[35%] flex flex-col items-center">
                    <div data-pot className="mb-2 inline-flex items-center gap-2 rounded-full bg-black/45 px-4 py-1.5 text-sm">
                        <span className="text-[#d6d0c4]">{t("Пот")}</span><strong className="tabular-nums text-gold-400">{number(state.pot)}</strong>
                    </div>
                    <div key={state.handNumber} role="group" aria-label={t("Общи карти")} className="flex gap-1 sm:gap-1.5">
                        {Array.from({ length: 5 }, (_, index) => (
                            <div key={index} className="h-[64px] w-[44px] rounded-md sm:h-[86px] sm:w-[60px]">
                                {state.board[index]
                                    ? <BoardCard delay={(index - shownBoard) * 130}><PokerCard card={state.board[index]} highlighted={isWinningCard(state.board[index])} muted={winningCards.length > 0 && !isWinningCard(state.board[index])} /></BoardCard>
                                    : <div className="h-full w-full rounded-lg border border-white/20 bg-black/15" />}
                            </div>
                        ))}
                    </div>
                </div>
                {seatedPlayers.map((player, index) => {
                    const slot = seatLayouts[seatedPlayers.length][index];
                    const position = positions[slot];
                    const active = state.actorSeat === player.seat;
                    const own = player.seat === state.yourSeat;
                    return (
                        <div key={player.seat} className="absolute top-[var(--top)] flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center sm:w-28 lg:top-[var(--wide-top)]"
                            style={{ left: `${position.left}%`, "--top": `${position.top}%`, "--wide-top": `${position.wide}%` } as CSSProperties}>
                            {!player.folded && player.cardCount > 0 && <div role="group" aria-label={own ? t("Твоите карти") : t("Карти на {name}", { name: player.name })}
                                key={state.handNumber} data-hole={player.seat}
                                className={`absolute bottom-full mb-6 flex lg:bottom-auto lg:top-1/2 lg:mb-0 lg:-translate-y-1/2 ${slot > 3 ? "lg:right-full lg:mr-1" : "lg:left-full lg:ml-1"} ${own || player.cards.length ? "-space-x-2" : "-space-x-3"}`}>
                                {player.cards.length ? player.cards.map((card, index) => (
                                    <div key={card.suit + card.rank} className={`${index === 0 ? "-rotate-6" : "rotate-6"} ${own ? "h-[70px] w-[49px] sm:h-[86px] sm:w-[60px]" : "h-[47px] w-[33px] sm:h-[59px] sm:w-[41px]"}`}>
                                        <PokerCard card={card} highlighted={results && player.won > 0 && player.bestHand.some(best => best.rank === card.rank && best.suit === card.suit)} />
                                    </div>
                                )) : Array.from({ length: player.cardCount }, (_, index) => <div key={index} className={`h-8 w-6 sm:h-10 sm:w-7 ${index === 0 ? "-rotate-8" : "rotate-8"}`}><CardBack /></div>)}
                            </div>}
                            {player.lastAction && <span className={`absolute bottom-full mb-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase shadow-md sm:text-xs ${active ? "border-gold-500 bg-gold-500 text-felt-950" : "border-gold-500/40 bg-[#262420] text-gold-400"}`}>{actionLabels[player.lastAction] ?? player.lastAction}</span>}
                            <div data-stack={player.seat}
                                className={`relative grid size-8 place-items-center rounded-full border text-sm font-semibold sm:size-10 lg:size-14 ${active || results && player.won > 0 ? "border-gold-500 bg-[#3b5246] text-gold-400 ring-2 ring-gold-500/40 shadow-[0_0_18px_#e5be7840]" : "border-white/30 bg-[#3a3a38] text-[#e2d8d2]"} ${player.folded || !player.connected ? "opacity-50" : ""}`}>
                                <PlayerAvatar avatar={player.isBot ? "robot" : undefined} photo={player.photo} className="rounded-full border-0" />
                                {player.seat === state.dealerSeat && <span role="img" aria-label={t("Дилър")} className="absolute -bottom-1 -right-2 grid size-4 place-items-center rounded-full bg-ink text-[9px] font-bold text-[#352730]">D</span>}
                            </div>
                            <span className="mt-0.5 w-full truncate text-center text-[11px] font-medium sm:text-xs lg:text-sm">{own ? t("Ти") : player.name}</span>
                            <span className={`rounded bg-[#161b18]/90 px-2 py-0.5 text-[11px] tabular-nums ${player.won ? "text-emerald-300" : "text-gold-500"}`}>{player.inHand && !player.folded && !results && player.chips === 0 ? "All-in" : !player.inHand && player.chips === 0 ? t("Отпаднал") : number(player.chips)}</span>
                            {active && <div role="progressbar" aria-label={t("Оставащо време")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(remaining * 100)} className="mt-1 h-1 w-12 overflow-hidden rounded-full bg-[#171a19]">
                                <div className="h-full origin-left bg-gold-500 transition-transform duration-100" style={{ transform: `scaleX(${Math.min(1, remaining)})` }} />
                            </div>}
                            {player.bet > 0 && !results && <span data-bet={player.seat} className={`absolute top-1/2 -translate-x-1/2 rounded-full border border-[#d3ab7c]/40 bg-[#1a1918] px-2 py-0.5 text-[10px] tabular-nums text-gold-400 ${slot === 0 ? "left-[130%] lg:left-[-30%]" : slot <= 3 ? "left-[130%] lg:left-[200%]" : "left-[-30%] lg:left-[-100%]"}`}>{number(player.bet)}</span>}
                        </div>
                    );
                })}
                {end.settled && <div className="absolute inset-0 z-30 grid overflow-y-auto bg-black/45 p-3 lg:rounded-2xl">
                    <div className="m-auto w-full max-w-sm">
                        <MatchEnd fresh={end.fresh} won={!!you && champion === you} title={!!you && champion === you ? t("Победа!") : t("{value} печели", { value: champion?.name ?? "" })}
                            note={state.handNumber === 1 ? t("След 1 ръка") : t("След {handNumber} ръце", { handNumber: state.handNumber })}
                            actions={!you ? undefined : {
                                rematch: state.rematch, mySeat: String(state.yourSeat), disabled, onRematch, onLobby: you.isHost ? onReturn : undefined,
                                others: state.players.filter(player => player.seat !== state.yourSeat).map(player => ({ ...player, seat: String(player.seat) }))
                            }} />
                    </div>
                </div>}
            </section>
            <p role="status" className="sr-only">{results || !actor ? "" : yourTurn ? t("Твой ред е.{word}", { word: state.toCall > 0 ? t(" За плащане: {number}.", { number: number(state.toCall) }) : "" }) : t("На ход е {name}.", { name: actor.name })}</p>
            {results ? <section aria-label={t("Резултат от ръката")} className="mx-auto mt-3 max-w-xl rounded-xl border border-gold-500/50 bg-felt-800 p-3 text-center">
                {state.potResults.length > 1 && <div className="mb-2 space-y-1 border-b border-gold-500/20 pb-2">
                    {state.potResults.map((pot, index) => <p key={index} className="text-xs text-soft">
                        {index === 0 ? t("Основен пот") : t("Страничен пот {index}", { index })} · {number(pot.amount)} · {pot.winnerSeats.map(seat => state.players.find(player => player.seat === seat)?.name).join(", ")}
                    </p>)}
                </div>}
                {winners.map(player => <button key={player.seat} type="button" onClick={() => setSelectedWinner(player.seat)}
                    aria-pressed={focusedWinner?.seat === player.seat}
                    className={`block w-full cursor-pointer rounded-lg px-2 py-2 text-sm ${focusedWinner?.seat === player.seat ? "bg-gold-500/10" : "hover:bg-white/5"}`}>
                    <span className="font-semibold">{player.name}</span>
                    <span className="ml-2 font-bold tabular-nums text-gold-500">+{number(player.won)}</span>
                    {player.handName && <span className="ml-2 text-xs text-gold-400">{player.handName}</span>}
                </button>)}
                {winningCards.length > 0 && <div role="group" aria-label={t("{name}: {handName}, най-добрите пет карти", { name: focusedWinner.name, handName: focusedWinner.handName })} className="mt-3 flex flex-wrap justify-center gap-1.5">
                    {[...winningCards].sort((left, right) => Number(makesCombination(right)) - Number(makesCombination(left))).map(card => <span key={card.rank + card.suit} className={`flex items-center gap-1 rounded border px-2 py-1 text-sm font-bold ${card.suit === "Hearts" || card.suit === "Diamonds" ? "text-[#ff9aa7]" : "text-white"} ${makesCombination(card) ? "border-gold-500 bg-gold-500/20" : "border-white/20 opacity-60"}`}>
                        {cardRankLabels[card.rank] ?? card.rank}
                        <SuitIcon suit={card.suit} className="size-4" />
                    </span>)}
                </div>}
                {state.phase === "Results" && <p className="mt-1 text-xs text-soft">{t("Следваща ръка…")}</p>}
            </section> : yourTurn && <PokerActions key={`${state.handNumber}:${state.phase}:${state.actorSeat}:${state.minimumRaiseTo}:${state.maximumRaiseTo}:${state.toCall}`}
                state={state} disabled={disabled} onAct={onAct} />}
        </>
    );
}
