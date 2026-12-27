import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { CardDto, VisibleCallout } from "../../types/game";
import type { SantasePlayer, SantaseSnapshot } from "../../types/santase";
import type { TableReaction } from "../../services/callouts";
import { useTurnFocus } from "../../hooks/useTurnFocus";
import PlayingCard from "../PlayingCard";
import CardBack from "../CardBack";
import SuitIcon from "../SuitIcon";
import PlayerAvatar from "../PlayerAvatar";
import PlayerSpeechBubble from "../PlayerSpeechBubble";
import TableReactionMenu from "../TableReactionMenu";
import { resultText, sameCard, secondsLeft, sortSantaseHand, suitNames } from "../../services/santase";
import MatchEnd from "../ui/MatchEnd";
import PlayedCard from "../table/PlayedCard";
import { useSettled } from "../../hooks/useSettled";
import { primaryButton } from "../ui/styles";
import PlayerMenu, { MutedIcon } from "../ui/PlayerMenu";
import type { ReportReason } from "../../services/reports";
import { isMuted, useMutes } from "../../services/mutes";
import TableFelt from "../table/TableFelt";
import { t } from "../../services/i18n";

/** How long the last trick stays in view before the result covers it. */
const resultPause = 1600;
const smallCard = "h-[76px] w-[53px] sm:h-[91px] sm:w-[63px]";
const actionButton = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition disabled:cursor-default disabled:opacity-40";

/** The Santase table: the opponent on top, you at the bottom, talon and trump on the left, the trick in the middle. */
export default function SantaseTable({ state, receivedAt, disabled, bubbles, onAct, onNext, onReturn, onRematch, onQuickAgain, onReaction, onBlock, onReport, signedIn = false }: {
    state: SantaseSnapshot;
    receivedAt: number;
    disabled: boolean;
    bubbles: VisibleCallout[];
    onAct: (kind: string, suit?: string, rank?: string) => Promise<void>;
    onNext: () => Promise<void>;
    onReturn: () => Promise<void>;
    onRematch: () => Promise<void>;
    onQuickAgain: () => Promise<void>;
    onReaction: (reaction: TableReaction) => Promise<void>;
    /** Blocks your signed-in opponent; offered in their name's menu only when you are signed in. */
    onBlock?: (seat: number) => Promise<unknown>;
    onReport?: (seat: number, reason: ReportReason) => Promise<boolean | void>;
    signedIn?: boolean;
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const deal = state.deal;
    // Spectators sit where seat 0 sits.
    const bottomSeat = state.yourSeat < 0 ? 0 : state.yourSeat;
    const topSeat = 1 - bottomSeat;
    const me = state.players.find(player => player.seat === bottomSeat);
    const opponent = state.players.find(player => player.seat === topSeat);
    const names: [string, string] = [0, 1].map(seat => state.players.find(player => player.seat === seat)?.name ?? state.leftName ?? "—") as [string, string];
    const legal = deal?.legal ?? null;
    const yourTurn = !!legal && state.phase === "Playing";
    const hand = deal ? sortSantaseHand(deal.yourHand, deal.trump) : [];
    const table = useRef<HTMLElement>(null);
    useTurnFocus(table, yourTurn && !disabled);
    const playable = (card: CardDto) => !!legal?.plays.some(play => sameCard(play, card));

    // A finished trick stays in the middle for a moment, so the second card can be seen.
    const trickKey = deal ? `${state.code}:${deal.dealer}:${state.history.length}:${deal.trickCount}` : "";
    const [fadedTrick, setFadedTrick] = useState("");
    useEffect(() => {
        if (!trickKey) return;
        const timer = window.setTimeout(() => setFadedTrick(trickKey), 1500);
        return () => window.clearTimeout(timer);
    }, [trickKey]);
    const trick: { seat: number; card: CardDto }[] = deal?.ledCard
        ? [{ seat: deal.leader, card: deal.ledCard }]
        : deal?.lastTrick && fadedTrick !== trickKey
            ? [{ seat: deal.lastTrick.leader, card: deal.lastTrick.lead }, { seat: 1 - deal.lastTrick.leader, card: deal.lastTrick.follow }]
            : [];

    const trickDone = trick.length === 2;
    const result = useSettled(state.phase === "DealOver" || state.phase === "Complete", state.leftName ? 0 : resultPause);
    // The match result has the score, so the side panels make room for it.
    const matchOver = result.settled && state.phase === "Complete";
    const [initialVersion] = useState(state.version);
    const collected = trickDone && deal?.lastTrick ? (deal.lastTrick.winner === topSeat ? "-150px" : "170px") : undefined;

    // A 66 call short of 66 asks once more; the question resets after each trick or change in points.
    const myPoints = me?.points ?? null;
    const [confirmDeclare, setConfirmDeclare] = useState(false);
    const declareKey = `${trickKey}:${myPoints}`;
    const [confirmKey, setConfirmKey] = useState(declareKey);
    if (confirmKey !== declareKey) { setConfirmKey(declareKey); setConfirmDeclare(false); }
    const declare = () => {
        if (myPoints !== null && myPoints < 66 && !confirmDeclare) { setConfirmDeclare(true); return; }
        setConfirmDeclare(false);
        void onAct("Declare");
    };

    const status = state.phase !== "Playing" || !deal ? null
        : yourTurn ? deal.announcedMarriage ? t("Изиграй дамата или попа на {suitNames}", { suitNames: suitNames[deal.announcedMarriage] }) : deal.ledCard ? t("Твой ход: отговори") : t("Твой ход")
            : t("Ход на {names}", { names: names[deal.toAct] });

    return <>
        <div className="lg:hidden"><Scoreboard state={state} names={names} bottomSeat={bottomSeat} /></div>
        <section ref={table} aria-label={t("Маса за сантасе")} className="relative isolate mx-auto flex min-h-[460px] max-w-3xl flex-col justify-between overflow-visible rounded-2xl border border-[var(--felt-border)] bg-[var(--felt-base)] px-2 pt-3 pb-16 shadow-2xl sm:min-h-[560px] sm:rounded-2xl sm:px-5 sm:pb-20 lg:h-[clamp(540px,calc(100dvh-5.5rem),820px)] lg:max-w-5xl 2xl:max-w-6xl lg:border-0 lg:bg-transparent lg:px-2 lg:pt-1 lg:pb-3 lg:shadow-none">
            <TableFelt accent="teal" bare className="inset-x-1.5 inset-y-2 sm:inset-x-6 sm:inset-y-4 lg:inset-x-0 lg:bottom-[72px] lg:top-8 lg:!rounded-full" />

            {/* Opponent */}
            <div className="flex items-start justify-between gap-2 lg:flex-col lg:items-center lg:gap-1.5">
                <PlayerPlate player={opponent} state={state} receivedAt={receivedAt} bubbles={bubbles} bubbleAt="below"
                    onOpenMenu={!state.isSpectator && opponent && !opponent.isBot ? () => setMenuOpen(true) : undefined} canBlock={signedIn && !!onBlock} />
                {menuOpen && opponent && <PlayerMenu game="santase" code={state.code} seat={String(opponent.seat)} name={opponent.name} playerId={opponent.playerId}
                    signedIn={signedIn && !!onBlock} onBlock={async () => { await onBlock!(opponent.seat); }}
                    onReport={onReport && (reason => onReport(opponent.seat, reason))} onClose={() => setMenuOpen(false)} />}
                <div className="flex min-w-0 justify-end pr-1" role="group" aria-label={t("{value}: {value2} карти", { value: opponent?.name ?? t("Противник"), value2: opponent?.cardCount ?? 0 })}>
                    {deal && <OpponentCards count={opponent?.cardCount ?? 0} known={state.yourSeat < 0 ? [] : deal.knownOpponentCards} />}
                </div>
            </div>

            {/* Talon and trick */}
            <div className="relative my-3 grid min-h-[170px] grid-cols-[auto_1fr] items-center gap-2 sm:min-h-[210px] lg:my-0 lg:min-h-[180px] lg:flex-1 lg:grid-cols-[1fr_15rem_1fr] lg:gap-6">
                {deal && !matchOver ? <Talon state={state} /> : <span />}
                <div className="relative flex h-full min-h-[150px] items-center justify-center" role="group" aria-live="polite" aria-label={t("Ръката на масата")}>
                    <div className={`absolute inset-0 flex items-center justify-center ${collected ? "trick-collect" : ""}`} style={{ "--collect-y": collected } as CSSProperties}>
                    {trick.map(({ seat, card }) => {
                        const fromTop = seat === topSeat;
                        return <div key={`${card.suit}-${card.rank}`} className="absolute"
                            style={{ transform: `translate(${fromTop ? -18 : 18}px, ${fromTop ? -22 : 22}px) rotate(${fromTop ? -4 : 5}deg)` }}>
                            <PlayedCard card={card} animate={state.version > initialVersion} x={0} y={fromTop ? -90 : 110} />
                        </div>;
                    })}
                    </div>
                    {/* Whose turn shows on the plates; only the marriage rule stays visible, since it limits the play. */}
                    {status && (!trick.length && yourTurn && deal?.announcedMarriage
                        ? <p className="rounded-full bg-[var(--felt-label)] px-3 py-1 text-sm font-semibold text-white/90">{status}</p>
                        : <p className="sr-only">{status}</p>)}
                </div>
                {!matchOver && <MatchScore state={state} names={names} bottomSeat={bottomSeat} />}
                {result.settled && state.phase === "DealOver" && deal?.result && <DealResult state={state} names={names} bottomSeat={bottomSeat} receivedAt={receivedAt} disabled={disabled} onNext={onNext} />}
                {result.settled && state.phase === "Complete" && <MatchResult state={state} fresh={result.fresh} names={names} bottomSeat={bottomSeat} disabled={disabled} onReturn={onReturn} onRematch={onRematch} onQuickAgain={onQuickAgain} />}
            </div>

            {/* You */}
            <div className="lg:grid lg:grid-cols-[1fr_auto_1fr] lg:grid-rows-[2.75rem_auto] lg:items-end lg:gap-x-4 lg:gap-y-2">
                <div className="mb-2 flex flex-wrap items-end justify-between gap-2 lg:contents">
                    <div className="min-w-0 lg:row-start-2 lg:mb-5 lg:justify-self-end"><PlayerPlate player={me} state={state} receivedAt={receivedAt} bubbles={bubbles} bubbleAt="above" showPoints /></div>
                    {yourTurn && legal && <div role="group" aria-label={t("Обяви")} className="flex flex-wrap justify-end gap-1.5 lg:col-span-3 lg:row-start-1 lg:flex-nowrap lg:justify-center lg:gap-2.5 lg:[&>button]:min-w-24 lg:[&>button]:px-4 lg:[&>button]:shadow-[0_6px_18px_#0006]">
                        {legal.marriages.map(suit => {
                            const points = suit === deal!.trump ? 40 : 20;
                            return <button key={suit} type="button" disabled={disabled} onClick={() => void onAct("Marriage", suit)}
                                aria-label={t("Обяви {points} на {suitNames}", { points, suitNames: suitNames[suit] })}
                                className={`${actionButton} border-gold-500/60 bg-paper text-felt-950 hover:bg-white`}>
                                {points}<SuitIcon suit={suit} colored className="size-4" />
                            </button>;
                        })}
                        {legal.canSwapNine && <button type="button" disabled={disabled} onClick={() => void onAct("SwapNine")}
                            className={`${actionButton} border-gold-500/50 bg-[var(--felt-panel)] text-gold-400 hover:bg-[var(--felt-panel-hover)]`}>
                            {t("Смени 9-ката")}
                        </button>}
                        {legal.canClose && <button type="button" disabled={disabled} onClick={() => void onAct("Close")}
                            title={t("Затвори тестето: оттук нататък се отговаря на боя и се взема, ако може")}
                            className={`${actionButton} border-gold-500/50 bg-[var(--felt-panel)] text-gold-400 hover:bg-[var(--felt-panel-hover)]`}>
                            {t("Затвори")}
                        </button>}
                        {legal.canDeclare && <button type="button" disabled={disabled} onClick={declare}
                            aria-label={confirmDeclare ? t("Имаш {myPoints} точки. Обяви 66 въпреки това", { myPoints }) : t("Обяви 66")}
                            className={`${actionButton} ${confirmDeclare ? "border-red-300/60 bg-red-950/70 text-red-100" : "border-gold-400 bg-gold-500 text-felt-950 hover:bg-gold-400"}`}>
                            {confirmDeclare ? t("Само {myPoints}. Сигурен?", { myPoints }) : "66!"}
                        </button>}
                    </div>}
                </div>
                <div role="group" tabIndex={-1} data-turn className="flex min-h-[102px] justify-center outline-none sm:min-h-[135px] lg:col-start-2 lg:row-start-2" aria-label={state.yourSeat < 0 ? undefined : t("Твоите карти")}>
                    {state.yourSeat < 0
                        ? <OpponentCards count={me?.cardCount ?? 0} known={[]} />
                        : hand.map((card, index) => <DealtCard key={`${card.suit}-${card.rank}`} delay={deal!.trickCount || deal!.ledCard ? 350 : index * 70} className={index ? "-ml-5 sm:-ml-2 lg:-ml-4" : ""}>
                            <PlayingCard card={card} playable={yourTurn && playable(card)} disabled={disabled}
                                onClick={yourTurn ? () => void onAct("Play", card.suit, card.rank) : undefined} />
                        </DealtCard>)}
                </div>
            </div>

            {/* On desktop your plate stands at the left of the hand, so the reactions move to its right. */}
            <div className="pointer-events-none lg:absolute lg:bottom-3 lg:left-[calc(50%+16.5rem)] lg:right-0 lg:h-14">
            <TableReactionMenu disabled={disabled || state.isSpectator || state.phase === "Lobby"} cutting={false} promptOpen={false}
                clearingDropButton={false} onSend={onReaction}
                premium={!!state.players.find(player => player.seat === state.yourSeat)?.isPremium} />
            </div>
        </section>
    </>;
}

/** A card arriving in your hand from the talon. The delay is fixed on arrival, or a later change would replay it. */
function DealtCard({ delay, className, children }: { delay: number; className: string; children: ReactNode }) {
    const [animationDelay] = useState(`${delay}ms`);
    return <div className={`card-dealt ${className}`} style={{ animationDelay }}>{children}</div>;
}

/** Match score to 11 above the felt; game points per deal won sit under the names. */
function Scoreboard({ state, names, bottomSeat }: { state: SantaseSnapshot; names: [string, string]; bottomSeat: number }) {
    const seats = [bottomSeat, 1 - bottomSeat];
    const label = (seat: number) => state.yourSeat === seat ? t("Ти") : names[seat];
    return <div className="mx-auto mb-2 flex max-w-3xl items-center justify-between gap-3 px-1 text-sm">
        <p role="img" aria-label={t("Резултат: {label} {value}, {label2} {value2}", { label: label(seats[0]), value: state.score[seats[0]], label2: label(seats[1]), value2: state.score[seats[1]] })} className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-soft">{label(seats[0])}</span>
            <span className="text-xl font-bold tabular-nums text-ink">{state.score[seats[0]]}</span>
            <span className="text-muted">:</span>
            <span className="text-xl font-bold tabular-nums text-ink">{state.score[seats[1]]}</span>
            <span className="truncate text-soft">{label(seats[1])}</span>
        </p>
        <span className="shrink-0 text-xs text-muted">{t("до {winningScore} · раздаване {value}", { winningScore: state.winningScore, value: state.history.length + (state.phase === "Playing" ? 1 : 0) })}</span>
    </div>;
}

/** Desktop: the match score opposite the talon, so the felt is balanced and nothing sits above the table. */
function MatchScore({ state, names, bottomSeat }: { state: SantaseSnapshot; names: [string, string]; bottomSeat: number }) {
    return <div className="hidden w-44 rounded-xl bg-black/25 px-4 py-3 text-sm text-white lg:block">
        <p className="text-xs text-white/65">{t("Мач до {winningScore}", { winningScore: state.winningScore })}</p>
        <dl className="mt-1.5 grid gap-1">
            {[1 - bottomSeat, bottomSeat].map(seat => <div key={seat} className="flex items-baseline justify-between gap-3">
                <dt className="truncate text-white/85">{state.yourSeat === seat ? t("Ти") : names[seat]}</dt>
                <dd className="text-xl font-bold leading-tight tabular-nums">{state.score[seat]}</dd>
            </div>)}
        </dl>
        <p className="mt-1.5 text-xs text-white/65">{t("Раздаване {value}", { value: state.history.length + (state.phase === "Playing" ? 1 : 0) })}</p>
    </div>;
}

function PlayerPlate({ player, state, receivedAt, bubbles, bubbleAt, showPoints = false, onOpenMenu, canBlock = false }: {
    player: SantasePlayer | undefined;
    state: SantaseSnapshot;
    receivedAt: number;
    bubbles: VisibleCallout[];
    bubbleAt: "above" | "below";
    showPoints?: boolean;
    /** Set for your opponent: their name opens the mute and block menu. */
    onOpenMenu?: () => void;
    canBlock?: boolean;
}) {
    useMutes();
    if (!player) return <div />;
    const muted = !!onOpenMenu && isMuted("santase", state.code, String(player.seat), player.name);
    const deal = state.deal;
    const acting = state.phase === "Playing" && deal?.toAct === player.seat;
    const marriages = deal?.marriages.filter(marriage => marriage.seat === player.seat) ?? [];
    const said = bubbles.filter(bubble => bubble.seat === String(player.seat));
    const points = player.points;
    return <div className={`relative flex min-w-0 items-center gap-2 lg:min-w-40 lg:gap-3 lg:rounded-2xl lg:border lg:bg-[#0e1714]/95 lg:py-1.5 lg:pl-1.5 lg:pr-4 ${acting
        ? "lg:border-gold-400 lg:shadow-[0_0_0_3px_#e5be7833,0_0_28px_#e5be7855]" : "lg:border-white/12 lg:shadow-[0_8px_22px_#0008]"}`}>
        <span className="relative size-11 shrink-0 sm:size-12">
            <PlayerAvatar avatar={player.isBot ? "robot" : undefined} photo={player.photo} active={acting} premium={!!player.isPremium} />
            {said.length > 0 && <PlayerSpeechBubble callouts={said} name={player.name} position={bubbleAt} />}
        </span>
        <span className="min-w-0">
            <span className="flex items-center gap-1.5">
                {onOpenMenu
                    ? <button type="button" onClick={onOpenMenu} aria-haspopup="dialog" aria-label={`${player.name}: ${canBlock ? t("виж профила, скрий реакциите или блокирай") : t("скрий реакциите")}`}
                        className="relative flex max-w-[9rem] cursor-pointer items-center gap-1 rounded bg-[var(--felt-label)] px-1.5 text-sm font-semibold text-white before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] transition hover:bg-black/50">
                        <span className="truncate">{player.name}</span>{muted && <MutedIcon />}
                    </button>
                    : <span className="max-w-[9rem] truncate rounded bg-[var(--felt-label)] px-1.5 text-sm font-semibold text-white">{player.name}</span>}
                {acting && <span className="hidden text-xs font-semibold text-gold-400 lg:inline">{player.seat === state.yourSeat ? t("Твой ред") : t("На ход")}</span>}
                {!player.connected && <span className="text-xs text-red-200">{t("без връзка")}</span>}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-white/75">
                {deal && <span>{player.tricksWon === 1 ? t("1 ръка") : t("{tricksWon} ръце", { tricksWon: player.tricksWon })}</span>}
                {showPoints && points !== null && state.phase === "Playing" && <span className="rounded bg-black/25 px-1 font-semibold tabular-nums text-gold-400" title={t("Твоите точки в раздаването")}>{t("{points} т.", { points })}</span>}
                {marriages.map(marriage => <span key={marriage.suit} className="inline-flex items-center gap-0.5 rounded bg-paper px-1 font-bold text-felt-950">
                    {marriage.points}<SuitIcon suit={marriage.suit} colored className="size-3" />
                </span>)}
            </span>
            {acting && <TurnBar state={state} receivedAt={receivedAt} />}
        </span>
    </div>;
}

/** The share of the turn time left, counted locally from the snapshot's deadline. */
function TurnBar({ state, receivedAt }: { state: SantaseSnapshot; receivedAt: number }) {
    const [left, setLeft] = useState<number | null>(null);
    useEffect(() => {
        const update = () => setLeft(secondsLeft(state.deadlineUtc, state.serverTimeUtc, receivedAt, performance.now()));
        update();
        const timer = window.setInterval(update, 100);
        return () => window.clearInterval(timer);
    }, [state.deadlineUtc, state.serverTimeUtc, receivedAt]);
    if (left === null || left > state.turnSeconds) return null;
    const warning = left <= Math.min(5, state.turnSeconds / 3);
    return <span role="timer" aria-label={t("{value} секунди остават", { value: Math.ceil(left) })} className="mt-1 block h-1.5 w-24 overflow-hidden rounded-sm bg-black/35">
        <span className={`block h-full transition-[width] duration-100 ease-linear motion-reduce:transition-none ${warning ? "bg-rose-400" : "bg-gold-500"}`}
            style={{ width: `${Math.min(100, left / state.turnSeconds * 100)}%` }} />
    </span>;
}

/** Face-down cards in a tight fan; cards the opponent has shown (a marriage, the swapped trump) lie face up first. */
function OpponentCards({ count, known }: { count: number; known: CardDto[] }) {
    const shown = known.slice(0, count);
    return <div className="flex">
        {shown.map((card, index) => <div key={`${card.suit}-${card.rank}`} className={index ? "-ml-8 sm:-ml-9" : ""}><PlayingCard card={card} small /></div>)}
        {Array.from({ length: count - shown.length }, (_, index) => <span key={index} className={`${smallCard} block ${index || shown.length ? "-ml-8 sm:-ml-9" : ""}`}><CardBack /></span>)}
    </div>;
}

/** The talon with the trump card turned up across its foot; closed, it shows the trump suit and "Затворено". */
function Talon({ state }: { state: SantaseSnapshot }) {
    const deal = state.deal!;
    const closed = deal.closedBy !== null;
    const backs = Math.max(0, deal.talonCount - (deal.trumpCard ? 1 : 0));
    const label = closed ? t("Затворено от {value}. Коз {suitNames}", { value: state.players.find(player => player.seat === deal.closedBy)?.name ?? "", suitNames: suitNames[deal.trump] })
        : deal.talonCount ? t("Тесте: {talonCount} карти. Коз {suitNames}", { talonCount: deal.talonCount, suitNames: suitNames[deal.trump] }) : t("Тестето свърши. Коз {suitNames}", { suitNames: suitNames[deal.trump] });
    return <div role="group" aria-label={label} className="relative flex w-[88px] flex-col items-center gap-1 sm:w-[110px] lg:w-auto lg:flex-row lg:gap-3 lg:justify-self-end">
        <div className="relative h-[80px] w-[80px] shrink-0 sm:h-[96px] sm:w-[100px] lg:mr-8">
            {deal.trumpCard && !closed && <div className="absolute top-1/2 left-1/2 -translate-y-1/2 rotate-90"><PlayingCard card={deal.trumpCard} small /></div>}
            {backs > 0 && <span className={`${smallCard} absolute top-0 left-0 block ${closed ? "rotate-90 translate-x-3" : ""}`}>
                {backs > 1 && <span className={`${smallCard} absolute top-0.5 left-0.5 block`}><CardBack /></span>}
                <span className={`${smallCard} absolute block`}><CardBack /></span>
            </span>}
        </div>
        <span className="flex items-center gap-1 rounded-full bg-[var(--felt-label)] px-2 py-0.5 text-xs font-semibold text-white lg:hidden">
            <SuitIcon suit={deal.trump} className="size-3.5 text-white" />
            {closed ? t("Затворено") : deal.talonCount ? deal.talonCount : t("Коз")}
        </span>
        <span className="hidden rounded-xl bg-black/25 px-3 py-2 text-white lg:block">
            <span className="flex items-center gap-1.5 text-sm font-semibold">{t("Коз")} <SuitIcon suit={deal.trump} colored className="size-4 rounded-sm bg-paper p-0.5" /></span>
            <span className="mt-0.5 block whitespace-nowrap text-xs text-white/75">{closed ? t("Затворено") : deal.talonCount ? t("{talonCount} в тестето", { talonCount: deal.talonCount }) : t("Тестето свърши")}</span>
        </span>
    </div>;
}

function DealResult({ state, names, bottomSeat, receivedAt, disabled, onNext }: {
    state: SantaseSnapshot; names: [string, string]; bottomSeat: number; receivedAt: number; disabled: boolean; onNext: () => Promise<void>;
}) {
    const result = state.deal!.result!;
    const [left, setLeft] = useState<number | null>(null);
    useEffect(() => {
        const update = () => setLeft(secondsLeft(state.deadlineUtc, state.serverTimeUtc, receivedAt, performance.now()));
        update();
        const timer = window.setInterval(update, 250);
        return () => window.clearInterval(timer);
    }, [state.deadlineUtc, state.serverTimeUtc, receivedAt]);
    const youWon = result.winner === state.yourSeat;
    const title = state.yourSeat < 0 ? t("{names} печели раздаването", { names: names[result.winner] }) : youWon ? t("Спечели раздаването") : t("{names} печели раздаването", { names: names[result.winner] });
    const seats = [bottomSeat, 1 - bottomSeat];
    return <div role="dialog" aria-label={title} className="score-sheet-enter absolute inset-x-0 top-1/2 z-30 mx-auto w-[min(22rem,100%)] -translate-y-1/2 rounded-2xl border border-gold-500/50 bg-[var(--felt-menu)] p-4 text-center text-white shadow-2xl">
        <h2 className={`text-lg font-bold ${youWon ? "text-gold-400" : "text-white"}`}>{title}</h2>
        <p className="mt-1 text-sm text-white/80">{resultText(result, names, state.deal!.closedBy)}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            {seats.map(seat => <div key={seat} className="rounded-lg bg-black/25 px-2 py-1.5">
                <dt className="truncate text-xs text-white/70">{state.yourSeat === seat ? t("Ти") : names[seat]}</dt>
                <dd className="font-bold tabular-nums">{t("{value} т.", { value: result.points[seat] })}{seat === result.winner && <span className="ml-1 text-gold-400">+{result.gamePoints}</span>}</dd>
            </div>)}
        </dl>
        {state.yourSeat >= 0 && <button type="button" disabled={disabled || state.readyForNext} onClick={() => void onNext()} className={`${primaryButton} mt-3 w-full py-2.5`}>
            {state.readyForNext ? t("Чакаме противника…") : t("Следващо раздаване")}
        </button>}
        {left !== null && <p className="mt-2 text-xs text-white/60 tabular-nums">{t("Започва след {value} сек.", { value: Math.ceil(left) })}</p>}
    </div>;
}

function MatchResult({ state, fresh, names, bottomSeat, disabled, onReturn, onRematch, onQuickAgain }: {
    state: SantaseSnapshot; fresh: boolean; names: [string, string]; bottomSeat: number; disabled: boolean;
    onReturn: () => Promise<void>; onRematch: () => Promise<void>; onQuickAgain: () => Promise<void>;
}) {
    const winner = state.winner ?? 0;
    const youWon = winner === state.yourSeat;
    const host = state.players.find(player => player.seat === state.yourSeat)?.isHost;
    const title = state.yourSeat < 0 ? t("{names} печели", { names: names[winner] }) : youWon ? t("Победа!") : t("{names} печели", { names: names[winner] });
    const seats = [bottomSeat, 1 - bottomSeat];
    return <div className="absolute inset-x-0 top-1/2 z-30 mx-auto w-[min(24rem,100%)] -translate-y-1/2">
        <MatchEnd fresh={fresh} won={youWon} title={title}
            note={state.leftName && <>{t("{leftName} напусна масата.{value}", { leftName: state.leftName, value: state.history.length === 0 && t(" Мачът не се брои, защото нямаше завършено раздаване.") })}</>}
            score={seats.map(seat => ({ label: state.yourSeat === seat ? t("Ти") : names[seat], value: state.score[seat] }))}
            rated={state.players.some(player => player.isBot) ? undefined : { game: "santase", scores: state.score, endedAt: state.serverTimeUtc }}
            actions={state.yourSeat < 0 ? undefined : {
                rematch: state.rematch, mySeat: String(state.yourSeat), disabled, onRematch,
                onQuickAgain: state.isQuick ? onQuickAgain : undefined, onLobby: host && !state.isQuick ? onReturn : undefined,
                others: state.players.filter(player => player.seat !== state.yourSeat && !state.mutedSeats?.includes(player.seat)).map(player => ({ ...player, seat: String(player.seat) }))
            }} />
    </div>;
}
