import { useEffect, useState } from "react";
import { getAccessToken, useAccount } from "../services/account";
import { clockOffset, countdown, ordinal, cupHoursLabel, cupHref, cupGameNames, cupPoints, cupStartLabel, cupTitles, loadCups } from "../services/cups";
import type { CupGame, CupGameView, CupRow, CupsView } from "../services/cups";
import { prepareCupShare, shareCupResult } from "../services/cupShare";
import type { PreparedShare } from "../services/cupShare";
import { track } from "../services/monitoring";
import AccountDialog from "./AccountDialog";
import PlayerAvatar from "./PlayerAvatar";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import { Wordmark } from "./ui/Brand";

const PollMs = 10_000;
const medals = ["", "bg-[#e5be78] text-[#17241d]", "bg-[#c9d1d6] text-[#1c2427]", "bg-[#c08a5b] text-[#21160d]"];

function Row({ row }: { row: CupRow }) {
    return (
        <li className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${row.isYou
            ? "bg-[#e5be78]/[0.08] ring-1 ring-[#e5be78]/40" : "odd:bg-white/[0.025]"}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${medals[row.place] ?? "text-[#8fa197]"}`}>
                {row.place}
            </span>
            <span className="size-10 shrink-0">
                <PlayerAvatar avatar={row.avatar ?? undefined} color={row.color ?? undefined} photo={row.photo} className="rounded-full" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-[#f6f4eb]">
                    {row.name}{row.isYou && <span className="ml-1.5 text-xs font-normal text-[#e5be78]">(вие)</span>}
                </span>
                <span className="block text-xs tabular-nums text-[#8fa197]">{row.wins} от {row.games} победи</span>
            </span>
            <span className="shrink-0 text-lg font-semibold tabular-nums text-[#f6f4eb]">
                {row.points}<span className="ml-1 text-xs font-medium text-[#8fa197]">т.</span>
            </span>
        </li>
    );
}

/** Ticks once a second, on the server's clock. */
function useServerNow(offset: number): number {
    const [now, setNow] = useState(() => Date.now() + offset);
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now() + offset), 1000);
        return () => window.clearInterval(timer);
    }, [offset]);
    return now;
}

function Status({ cup, now, signedIn, onSignIn }: { cup: CupGameView; now: number; signedIn: boolean; onSignIn: () => void }) {
    const play = "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#e5be78] px-6 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b]";
    if (cup.current) {
        const left = countdown(Date.parse(cup.current.endsAt), now);
        return <div className="rounded-3xl border border-[#e5be78]/35 bg-[#e5be78]/[0.06] px-5 py-6 text-center">
            <p className="text-sm font-medium text-[#e5be78]">Купата е отворена · {cupHoursLabel(cup.current)}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{left || "Приключва…"}</p>
            <p className="text-xs text-[#8fa197]">до края</p>
            <div className="mt-5">
                {signedIn
                    ? <a href={cupHref(cup.game)} className={play}>Играй в купата</a>
                    : <button type="button" onClick={onSignIn} className={play}>Влез, за да играеш</button>}
            </div>
        </div>;
    }
    if (!cup.next) return null;
    return <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] px-5 py-6 text-center">
        <p className="text-sm text-[#a9b8af]">Следващата купа е в {cupStartLabel(cup.next)} ч.</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums">{countdown(Date.parse(cup.next.startsAt), now)}</p>
        <p className="text-xs text-[#8fa197]">до началото</p>
        {!signedIn && <button type="button" onClick={onSignIn}
            className="mt-5 min-h-11 cursor-pointer rounded-full border border-[#e5be78]/45 px-5 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10">
            Влез, за да участваш
        </button>}
    </div>;
}

function YourResult({ game, row, final }: { game: CupGame; row: CupRow; final: boolean }) {
    const [shared, setShared] = useState<"" | "copied" | "failed">("");
    const [prepared, setPrepared] = useState<PreparedShare | null>(null);
    const { place, points, wins, games } = row;
    useEffect(() => {
        let current = true;
        void prepareCupShare(game, { place, points, wins, games }).then(result => { if (current) setPrepared(result); });
        return () => { current = false; };
    }, [game, place, points, wins, games]);
    const share = async () => {
        if (!prepared) return;
        const result = await shareCupResult(prepared);
        track("cup_share", { game });
        setShared(result === "shared" ? "" : result);
    };
    return <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3">
        <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">{final ? "Завърши" : "В момента си"} {ordinal(row.place)}</span>
            <span className="block text-xs tabular-nums text-[#8fa197]">{row.points} точки от {row.games} игри</span>
        </span>
        <button type="button" disabled={!prepared} onClick={() => void share()}
            className="min-h-10 shrink-0 cursor-pointer rounded-full border border-[#e5be78]/45 px-4 text-sm font-medium text-[#e5be78] transition hover:bg-[#e5be78]/10">
            {shared === "copied" ? "Копирано" : shared === "failed" ? "Опитай пак" : "Сподели"}
        </button>
    </div>;
}

export default function CupsPage({ onBack }: { onBack: () => void }) {
    const account = useAccount();
    const signedIn = account.status === "signedIn";
    const [game, setGame] = useState<CupGame>("belote");
    const [view, setView] = useState<CupsView | null | undefined>();
    const [offset, setOffset] = useState(0);
    const [signIn, setSignIn] = useState(false);
    const now = useServerNow(offset);

    useEffect(() => { window.scrollTo(0, 0); track("cups_viewed"); }, []);
    useEffect(() => {
        if (account.status === "loading") return;
        let current = true;
        const load = async () => {
            if (document.hidden) return;
            const result = await loadCups(getAccessToken());
            if (!current) return;
            setView(previous => result ?? (previous ? previous : null));
            if (result) setOffset(clockOffset(result.serverTime, Date.now()));
        };
        void load();
        const timer = window.setInterval(() => void load(), PollMs);
        return () => { current = false; window.clearInterval(timer); };
    }, [account.status]);

    const games = view?.games ?? [];
    const cup = games.find(item => item.game === game) ?? games[0];
    const shownId = cup?.current?.id ?? cup?.previous?.id;

    return (
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] px-4 pb-16 text-[#f6f4eb] sm:px-7">
            <div className="mx-auto max-w-md">
                <header className="relative flex h-16 items-center justify-center">
                    <button type="button" onClick={onBack} aria-label="Назад"
                        className="absolute left-0 grid size-10 cursor-pointer place-items-center rounded-full text-[#e5be78] transition hover:bg-white/5">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
                    </button>
                    <span className="text-lg font-bold"><Wordmark accent="text-[#e5be78]" /></span>
                </header>

                <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight">Седмични купи</h1>
                <p className="mx-auto mt-1.5 max-w-xs text-center text-xs leading-5 text-[#8fa197]">
                    Безплатни, за всички с профил. Играй колкото искаш игри, докато купата е отворена.
                </p>

                {games.length > 1 && <div role="tablist" aria-label="Игра" className="mx-auto mt-6 grid max-w-56 grid-cols-2 rounded-xl bg-black/25 p-1">
                    {games.map(item => (
                        <button key={item.game} type="button" role="tab" aria-selected={cup?.game === item.game} onClick={() => setGame(item.game)}
                            className={`min-h-9 cursor-pointer rounded-lg text-sm font-medium transition ${cup?.game === item.game
                                ? "bg-[#e5be78] text-[#17241d] shadow" : "text-[#a9b8af] hover:text-[#f6f4eb]"}`}>
                            {cupGameNames[item.game]}
                        </button>
                    ))}
                </div>}

                <section className="mt-6" aria-live="polite">
                    {view === undefined && <LoadingBlock className="py-12" />}
                    {view === null && <p className="py-12 text-center text-sm text-[#8fa197]">Купите не можаха да се заредят.</p>}
                    {view && (!view.enabled || !cup) && <p className="py-12 text-center text-sm text-[#8fa197]">В момента няма насрочени купи.</p>}
                    {cup && <>
                        <h2 className="mb-3 text-center text-lg font-semibold">{cupTitles[cup.game]}</h2>
                        <Status cup={cup} now={now} signedIn={signedIn} onSignIn={() => setSignIn(true)} />
                        {cup.you && shownId && <YourResult game={cup.game} row={cup.you} final={!cup.current} />}

                        <h3 className="mb-2 mt-8 text-sm font-semibold text-[#c9d4cd]">
                            {cup.current ? "Класиране" : cup.previous ? `Последната купа, ${cupStartLabel(cup.previous).split(",")[0]}` : "Класиране"}
                        </h3>
                        {cup.standings.length === 0
                            ? <p className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm text-[#8fa197]">
                                {cup.current ? "Още никой не е завършил игра. Бъди първият!" : "Още няма изиграна купа."}
                            </p>
                            : <ol className="space-y-1">{cup.standings.map(row => <Row key={`${row.place}-${row.name}`} row={row} />)}</ol>}
                    </>}
                </section>

                <section className="mt-10 rounded-3xl border border-white/[0.07] bg-white/[0.03] px-5 py-5 text-sm leading-6 text-[#c9d4cd]">
                    <h2 className="text-base font-semibold text-[#f6f4eb]">Как се играе</h2>
                    <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-[#e5be78]">
                        <li>Натисни „Играй в купата“, докато купата е отворена. Сядаш с други участници, а празните места заемат ботове.</li>
                        <li>Победа носи {cupPoints.win} точки, а победа веднага след победа — {cupPoints.streakWin}. Загубата не отнема точки.</li>
                        <li>При равни точки по-напред е този с повече победи, после с по-малко игри.</li>
                        <li>Игра, започнала преди края, се брои, дори да завърши след него.</li>
                        <li>Първите трима получават трофей в профила си.</li>
                        <li>Купата е по русенски правила, без домашни правила. Участието е безплатно.</li>
                    </ul>
                </section>
                <SiteFooter />
            </div>
            {signIn && <AccountDialog initialMode="signIn" onClose={() => setSignIn(false)} />}
        </main>
    );
}
