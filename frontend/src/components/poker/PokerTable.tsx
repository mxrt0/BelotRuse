import { useEffect, useState } from "react";
import type { PokerSnapshot } from "../../types/poker";
import PlayingCard from "../PlayingCard";
import CardBack from "../CardBack";

const positions = [
    { left: 50, top: 90 }, { left: 14, top: 82 }, { left: 14, top: 29 },
    { left: 50, top: 23 }, { left: 86, top: 29 }, { left: 86, top: 82 }
];
const seatLayouts: Record<number, number[]> = {
    2: [0, 3], 3: [0, 2, 4], 4: [0, 2, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5]
};
const phaseNames: Record<string, string> = { Preflop: "Префлоп", Flop: "Флоп", Turn: "Търн", River: "Ривър", Results: "Резултат", Complete: "Край на играта" };
const number = (value: number) => value.toLocaleString("bg-BG");

function PokerActions({ state, disabled, onAct }: {
    state: PokerSnapshot; disabled: boolean; onAct: (action: string, amount?: number) => Promise<void>;
}) {
    const minimum = Math.min(state.minimumRaiseTo, state.maximumRaiseTo);
    const [amount, setAmount] = useState(minimum);
    const validRaise = Number.isSafeInteger(amount) && amount >= minimum && amount <= state.maximumRaiseTo;
    const maximum = state.maximumRaiseTo;
    const callingAllIn = state.toCall > 0 && state.toCall === state.players.find(player => player.seat === state.yourSeat)?.chips;
    const callLabel = state.toCall > 0 ? `${callingAllIn ? "Ол-ин" : "Кол"} ${number(state.toCall)}` : "Чек";
    const actionButton = "min-h-11 cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold disabled:cursor-default disabled:opacity-40";
    return (
        <div className="mx-auto mt-3 max-w-xl rounded-xl border border-[#59444c] bg-[#1c2020] p-3">
            <div className="grid grid-cols-3 gap-2">
                <button type="button" disabled={disabled} onClick={() => void onAct("Fold")}
                    className={`${actionButton} border border-red-300/25 bg-[#38272a] text-red-200`}>Фолд</button>
                <button type="button" disabled={disabled} onClick={() => void onAct(state.toCall > 0 ? "Call" : "Check")}
                    className={`${actionButton} bg-[#e5be78] text-[#17241d]`}>{callLabel}</button>
                <button type="button" disabled={disabled || !state.canRaise || !validRaise} onClick={() => void onAct("Raise", amount)}
                    className={`${actionButton} border border-[#e5be78]/60 bg-[#47382d] text-[#f5d99c]`}>{state.minimumRaiseTo === state.bigBlind ? "Залог" : "Рейз"}</button>
            </div>
            {state.canRaise && <div className="mt-3 flex items-center gap-2">
                <input type="range" aria-label="Увеличение до" min={minimum} max={maximum} step={1}
                    value={Math.max(minimum, Math.min(maximum, amount || minimum))} disabled={disabled}
                    onChange={event => setAmount(Number(event.target.value))} className="min-w-0 flex-1 accent-[#e5be78]" />
                <input type="number" aria-label="Общ залог за рунда" min={minimum} max={maximum}
                    value={amount} disabled={disabled} onChange={event => setAmount(Number(event.target.value))}
                    className="min-h-10 w-24 rounded-lg border border-[#79614d] bg-[#0e1713] px-2 text-sm tabular-nums" />
                <button type="button" disabled={disabled} onClick={() => void onAct("Raise", maximum)}
                    className="min-h-10 cursor-pointer whitespace-nowrap rounded-lg border border-[#e5be78]/30 px-2 text-xs text-[#f5d99c] disabled:opacity-40">Ол-ин</button>
            </div>}
        </div>
    );
}

export default function PokerTable({ state, disabled, onAct, onReturn }: {
    state: PokerSnapshot;
    disabled: boolean;
    onAct: (action: string, amount?: number) => Promise<void>;
    onReturn: () => Promise<void>;
}) {
    const [remaining, setRemaining] = useState(1);
    useEffect(() => {
        if (!state.deadlineUtc) return;
        const duration = Date.parse(state.deadlineUtc) - Date.parse(state.serverTimeUtc);
        const start = performance.now();
        const timer = window.setInterval(() => {
            setRemaining(Math.max(0, (duration - (performance.now() - start)) / 30000));
        }, 100);
        return () => window.clearInterval(timer);
    }, [state.deadlineUtc, state.serverTimeUtc]);
    const results = state.phase === "Results" || state.phase === "Complete";
    const yourTurn = state.actorSeat === state.yourSeat && !results;
    const you = state.players.find(player => player.seat === state.yourSeat)!;
    const winners = state.players.filter(player => player.won > 0);
    const seatedPlayers = [...state.players].sort((left, right) =>
        (left.seat - state.yourSeat + 6) % 6 - (right.seat - state.yourSeat + 6) % 6);

    return (
        <>
            <div className="mb-2 flex items-center justify-between text-xs text-[#b5c2b9]">
                <span>{phaseNames[state.phase]} · #{state.handNumber}</span>
                <span>Блиндове {number(state.smallBlind)} / {number(state.bigBlind)}</span>
            </div>
            <section aria-label="Покер маса" className="relative h-[clamp(390px,58dvh,540px)] overflow-hidden rounded-3xl border border-[#56404a] bg-[#171a19] sm:h-[560px]">
                <div className="pointer-events-none absolute inset-x-7 inset-y-7 rounded-[48%] border-[7px] border-[#4b3339] bg-[radial-gradient(ellipse_at_center,#713d4a_0%,#452532_75%)] shadow-[inset_0_0_45px_#160e16aa,0_8px_20px_#0005] sm:inset-x-12 sm:rounded-[42%]" />
                <div className="absolute inset-x-0 top-[40%] flex flex-col items-center">
                    <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#21161d]/80 px-4 py-1.5 text-sm">
                        <span className="text-[#c9b6bb]">Пот</span><strong className="tabular-nums text-[#f1d39a]">{number(state.pot)}</strong>
                    </div>
                    <div key={state.handNumber} aria-label="Общи карти" className="flex gap-1 sm:gap-1.5">
                        {Array.from({ length: 5 }, (_, index) => (
                            <div key={index} className="h-[65px] w-[45px] overflow-hidden rounded-lg sm:h-[76px] sm:w-[53px]">
                                {state.board[index]
                                    ? <div className="origin-top-left scale-[0.85] sm:scale-100"><div className="poker-card-enter"><PlayingCard card={state.board[index]} small /></div></div>
                                    : <div className="h-full w-full rounded-lg border border-[#c7a0ae]/25 bg-[#21161d]/25" />}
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
                        <div key={player.seat} className="absolute flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center sm:w-28"
                            style={{ left: `${position.left}%`, top: `${position.top}%` }}>
                            {!player.folded && player.cardCount > 0 && <div aria-label={own ? "Вашите карти" : `Карти на ${player.name}`}
                                key={state.handNumber}
                                className={`absolute bottom-full mb-1 flex ${own || player.cards.length ? "-space-x-2" : "-space-x-3"}`}>
                                {player.cards.length ? player.cards.map((card, index) => (
                                    <div key={card.suit + card.rank} className={`${index === 0 ? "-rotate-6" : "rotate-6"} ${own ? "" : "h-[50px] w-[35px] sm:h-[59px] sm:w-[41px]"}`}>
                                        <div className={own ? undefined : "origin-top-left scale-[0.65]"}>
                                            <PlayingCard card={card} small />
                                        </div>
                                    </div>
                                )) : Array.from({ length: player.cardCount }, (_, index) => <div key={index} className={`h-8 w-6 sm:h-10 sm:w-7 ${index === 0 ? "-rotate-8" : "rotate-8"}`}><CardBack /></div>)}
                            </div>}
                            {player.lastAction && <span className="absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap text-[9px] font-semibold uppercase text-[#efc77d] sm:text-[10px]">{player.lastAction}</span>}
                            <div aria-label={active ? `${player.name} е на ход` : undefined}
                                className={`relative grid size-8 place-items-center rounded-full border text-sm font-semibold sm:size-10 ${active ? "border-[#e5be78] bg-[#3b5246] text-[#f1d39a] ring-2 ring-[#e5be78]/25" : "border-[#b29a96]/50 bg-[#41383d] text-[#e2d8d2]"} ${player.folded || !player.connected ? "opacity-50" : ""}`}>
                                {player.name.slice(0, 1).toLocaleUpperCase("bg-BG")}
                                {player.seat === state.dealerSeat && <span aria-label="Раздаващ" className="absolute -bottom-1 -right-2 grid size-4 place-items-center rounded-full bg-[#f5ead7] text-[9px] font-bold text-[#352730]">D</span>}
                            </div>
                            <span className="mt-0.5 w-full truncate text-center text-[11px] font-medium sm:text-xs">{own ? "Вие" : player.name}</span>
                            <span className={`rounded bg-[#161b18]/90 px-2 py-0.5 text-[11px] tabular-nums ${player.won ? "text-emerald-300" : "text-[#e5be78]"}`}>{player.inHand && !player.folded && !results && player.chips === 0 ? "Ол-ин" : !player.inHand && player.chips === 0 ? "Отпаднал" : number(player.chips)}</span>
                            {active && <div role="progressbar" aria-label="Време за ход" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(remaining * 100)} className="mt-1 h-1 w-12 overflow-hidden rounded-full bg-[#171a19]">
                                <div className="h-full origin-left bg-[#e5be78] transition-transform duration-100" style={{ transform: `scaleX(${Math.min(1, remaining)})` }} />
                            </div>}
                            {player.bet > 0 && !results && <span className={`absolute left-1/2 -translate-x-1/2 rounded-full border border-[#d3ab7c]/40 bg-[#21161d] px-2 py-0.5 text-[10px] tabular-nums text-[#f1d39a] ${slot === 0 ? "bottom-full mb-[90px]" : slot <= 3 ? "left-[130%] top-1/2" : "left-[-30%] top-1/2"}`}>{number(player.bet)}</span>}
                        </div>
                    );
                })}
            </section>
            {results ? <section aria-label="Резултат от раздаването" className="mx-auto mt-3 max-w-xl rounded-xl border border-[#e5be78]/50 bg-[#15251f] p-3 text-center">
                {state.potResults.length > 1 && <div className="mb-2 space-y-1 border-b border-[#e5be78]/20 pb-2">
                    {state.potResults.map((pot, index) => <p key={index} className="text-xs text-[#cbb9bd]">
                        {index === 0 ? "Основен пот" : `Страничен пот ${index}`} · {number(pot.amount)} · {pot.winnerSeats.map(seat => state.players.find(player => player.seat === seat)?.name).join(", ")}
                    </p>)}
                </div>}
                {winners.map(player => <p key={player.seat} className="text-sm">
                    <span className="font-semibold">{player.name}</span>
                    <span className="ml-2 font-bold tabular-nums text-[#e5be78]">+{number(player.won)}</span>
                    {player.handName && <span className="ml-2 text-xs text-[#b5c2b9]">{player.handName}</span>}
                </p>)}
                {state.phase === "Results" ? <p className="mt-1 text-xs text-[#b5c2b9]">Следващо раздаване…</p>
                    : <><p className="mt-2 font-semibold text-[#e5be78]">{state.players.find(player => player.chips > 0)?.name ?? ""} печели играта</p>
                        {you.isHost && <button type="button" disabled={disabled} onClick={() => void onReturn()}
                            className="mt-3 min-h-11 cursor-pointer rounded-lg bg-[#e5be78] px-5 py-2 text-sm font-semibold text-[#17241d] disabled:opacity-40">Играй отново</button>}</>}
            </section> : yourTurn && <PokerActions key={`${state.handNumber}:${state.phase}:${state.actorSeat}:${state.minimumRaiseTo}:${state.maximumRaiseTo}:${state.toCall}`}
                state={state} disabled={disabled} onAct={onAct} />}
        </>
    );
}
