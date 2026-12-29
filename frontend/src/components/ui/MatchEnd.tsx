import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTableFrame } from "../../hooks/useTableFrame";
import { useStanding } from "../../hooks/useStanding";
import { useAccount } from "../../services/account";
import { tableKind } from "../../services/matchEnd";
import type { EndedMatch } from "../../services/matchEnd";
import { rematchText } from "../../services/rematch";
import type { RematchView } from "../../services/rematch";
import { t } from "../../services/i18n";
import AccountDialog from "../AccountDialog";
import { LogoMark } from "./Brand";
import MatchEndPlayers from "./MatchEndPlayers";
import type { EndTeam } from "./MatchEndPlayers";
import MatchEndProgress, { CupResult } from "./MatchEndProgress";
import { compactOutline, goldOutlineButton } from "./styles";

const suits = ["♠", "♥", "♦", "♣"];
/** One short burst behind the result. It never takes a click. */
function WinBurst() {
    return <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-0">
        {Array.from({ length: 16 }, (_, index) => {
            const angle = index / 16 * 2 * Math.PI;
            const reach = index % 2 ? 150 : 105;
            return <span key={index} className={`win-burst ${index % 4 === 1 || index % 4 === 2 ? "text-red-300" : "text-gold-400"}`}
                style={{ "--burst-x": `${Math.cos(angle) * reach * 1.2}px`, "--burst-y": `${Math.sin(angle) * reach}px`, animationDelay: `${index % 4 * 40}ms` } as CSSProperties}>
                {suits[index % 4]}
            </span>;
        })}
    </span>;
}

/** Whole seconds left of a quick game's offer, counted from the snapshot that brought it; null when it stays open. */
function useSecondsLeft(rematch: RematchView | null | undefined): number | null {
    const [left, setLeft] = useState<{ of: RematchView; seconds: number } | null>(null);
    useEffect(() => {
        if (rematch?.secondsLeft == null) return;
        const ends = performance.now() + rematch.secondsLeft * 1000;
        const timer = window.setInterval(() => setLeft({ of: rematch, seconds: Math.max(0, Math.ceil((ends - performance.now()) / 1000)) }), 250);
        return () => window.clearInterval(timer);
    }, [rematch]);
    if (rematch?.secondsLeft == null) return null;
    return left?.of === rematch ? left.seconds : Math.ceil(rematch.secondsLeft);
}

const footerButton = "min-h-12 min-w-0 cursor-pointer whitespace-nowrap rounded-xl px-3 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:px-6 sm:text-base";
const mainButton = `${footerButton} flex-1 bg-gold-500 text-felt-950 hover:bg-gold-400`;
const quietButton = `${footerButton} border border-white/20 text-ink hover:border-gold-500/60`;
const leaveButton = `${footerButton} border border-red-300/35 text-red-200 hover:bg-red-950/50`;

/**
 * The end of a match, the same in every game: result, players, what the game brought and what to do next. It covers
 * the table, so the chat button and errors come with it (TableFrameContext). What is offered depends on the table:
 * a quick game moves on, a cup goes to its next game, and people at their own table stay together.
 */
export default function MatchEnd({ title, won, fresh, note, teams, mySeat, ended, rated, isQuick, cupId, rematch, disabled, onRematch, onQuickAgain, onLobby, children }: {
    title: string;
    /** You won; spectators and losers get no burst. */
    won: boolean;
    /** The match ended while this page was open. */
    fresh: boolean;
    note?: ReactNode;
    /** Yours first. Poker has everyone in one. */
    teams: EndTeam[];
    /** Null for spectators, who only watch. */
    mySeat: string | null;
    ended: EndedMatch;
    /** Whether the game may move ratings. */
    rated: boolean;
    isQuick?: boolean;
    cupId?: string | null;
    rematch?: RematchView | null;
    disabled: boolean;
    onRematch: () => Promise<void>;
    /** Looks for the next game: of the same cup or league, or an ordinary quick one. */
    onQuickAgain?: (cup: boolean) => Promise<void>;
    onLobby: () => Promise<void>;
    children?: ReactNode;
}) {
    const frame = useTableFrame();
    const account = useAccount();
    const [celebrate] = useState(won && fresh);
    const [signUp, setSignUp] = useState(false);
    // What went wrong during play is over with the game.
    const [oldError] = useState(frame?.error ?? null);
    const screen = useRef<HTMLElement>(null);
    const kind = tableKind(isQuick, cupId);
    const playing = mySeat !== null;
    const standing = useStanding(playing ? cupId : null, fresh);
    const seconds = useSecondsLeft(rematch);
    const offered = rematch && seconds !== 0 ? rematch : null;
    const people = teams.flatMap(team => team.players).filter(player => !player.isBot);
    const agreed = playing && !!offered?.agreed.includes(mySeat);
    const silent = offered?.canStartWithout && people.find(player => player.seat === mySeat)?.isHost
        ? people.filter(player => player.seat !== mySeat && !offered.agreed.includes(player.seat)).map(player => player.name) : [];

    // The page behind stays where it is, and keys start here without a button being one Enter away.
    useEffect(() => {
        const { overflow } = document.body.style;
        document.body.style.overflow = "hidden";
        screen.current?.focus({ preventScroll: true });
        return () => { document.body.style.overflow = overflow; };
    }, []);

    const answer = offered && rematchText(offered);
    const quickRematch = playing && !!offered && kind === "quick";
    const cupOpen = kind === "cup" && standing?.open !== false;
    const rematchLabel = agreed ? t("Чакаме…") : seconds === null ? t("Реванш") : t("Реванш ({seconds})", { seconds });

    return <>{createPortal(<section ref={screen} role="dialog" aria-modal={!frame?.chatOpen} aria-label={title} tabIndex={-1}
        className={`match-end-enter fixed inset-0 z-[60] flex flex-col bg-felt-950 text-ink outline-none ${frame?.chatOpen ? "xl:right-80" : ""}`}>
        <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${won ? "bg-[radial-gradient(ellipse_70%_45%_at_50%_0%,#e5be7838,transparent),radial-gradient(ellipse_100%_70%_at_50%_10%,var(--felt-mid),transparent)]" : "bg-[radial-gradient(ellipse_100%_60%_at_50%_0%,var(--felt-dark),transparent)]"}`} />
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="absolute right-2 top-2 z-10 sm:right-4 sm:top-4">{frame?.chatButton}</div>
            <div className="mx-auto w-full max-w-2xl px-3 pb-5 pt-5 sm:px-6 sm:pt-8">
                <header className="relative px-12 text-center">
                    {celebrate && <WinBurst />}
                    <LogoMark className="mx-auto size-9 sm:size-11" />
                    <h2 role="status" className={`mt-1.5 text-balance text-3xl font-extrabold tracking-tight sm:text-5xl ${won ? "text-gold-400" : "text-ink"}`}>{title}</h2>
                    {note && <p className="mt-1.5 text-balance text-sm text-soft">{note}</p>}
                </header>
                {frame?.error && frame.error !== oldError && <p role="alert" className="mt-3 rounded-xl border border-red-400/30 bg-red-950/60 px-4 py-3 text-center text-sm text-red-200">{frame.error}</p>}

                <MatchEndPlayers teams={teams} mySeat={mySeat} rematch={offered}>
                    {(answer || quickRematch || silent.length > 0) && <>
                    {answer && <p role="status" className="text-center text-sm text-soft">{answer}</p>}
                    {quickRematch && <button type="button" disabled={disabled || agreed} onClick={() => void onRematch()} className={`${compactOutline} tabular-nums`}>{rematchLabel}</button>}
                    {silent.length > 0 && <button type="button" disabled={disabled} onClick={() => void frame?.onStartWithout()} className={goldOutlineButton}>
                        {t("Започни без {names}", { names: silent.join(", ") })}
                    </button>}
                    </>}
                </MatchEndPlayers>

                {playing && kind === "cup" && standing && <CupResult standing={standing} />}
                {playing && account.status === "signedIn" && <MatchEndProgress ended={ended} fresh={fresh} rated={rated} />}
                {playing && account.status === "guest" && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-500/35 bg-felt-900/90 p-4">
                    <p className="min-w-0 flex-[1_1_12rem] text-pretty text-sm font-semibold">{t("Пази рейтинг, победи и постижения")}</p>
                    <button type="button" onClick={() => setSignUp(true)} className={compactOutline}>{t("Създай профил")}</button>
                </div>}
                {children}
            </div>
        </div>
        <footer className="relative border-t border-white/10 bg-felt-950/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mx-auto flex w-full max-w-2xl gap-2 px-3 sm:gap-3 sm:px-6">
                <button type="button" disabled={disabled} onClick={() => frame?.onLeave()} className={playing ? leaveButton : `${leaveButton} flex-1`}>{playing ? t("Напусни") : t("Спри наблюдаването")}</button>
                {playing && (kind !== "table" ? <button type="button" disabled={disabled} onClick={() => void onQuickAgain?.(cupOpen)} className={mainButton}>
                    {!cupOpen ? t("Нова бърза игра") : t("Следваща игра")}
                </button> : <>
                    <button type="button" disabled={disabled} onClick={() => void onLobby()} className={offered ? quietButton : mainButton}>{t("Към лобито")}</button>
                    {offered && <button type="button" disabled={disabled || agreed} onClick={() => void onRematch()} className={mainButton}>{rematchLabel}</button>}
                </>)}
            </div>
        </footer>
    </section>, document.body)}
    {signUp && <AccountDialog initialMode="signUp" onClose={() => setSignUp(false)} />}</>;
}
