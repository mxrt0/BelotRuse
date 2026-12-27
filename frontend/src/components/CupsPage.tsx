import SiteTopbar from "./ui/SiteTopbar";
import { useEffect, useState } from "react";
import { getAccessToken, useAccount } from "../services/account";
import { clockOffset, countdown, ordinal, cupHoursLabel, cupHref, cupGameNames, cupPoints, cupStartLabel, cupTitles, loadCups } from "../services/cups";
import type { CupGame, CupGameView, CupRow, CupsView } from "../services/cups";
import { prepareCupShare, shareCupResult } from "../services/cupShare";
import type { PreparedShare } from "../services/cupShare";
import { track } from "../services/monitoring";
import AccountDialog from "./AccountDialog";
import StandingRow from "./ui/StandingRow";
import { usePushKey } from "../services/push";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import { compactOutline, compactPrimary, pageTitle } from "./ui/styles";
import { t } from "../services/i18n";

const PollMs = 10_000;
/** Ticks once a second, on the server's clock. */
function useServerNow(offset: number): number {
    const [now, setNow] = useState(() => Date.now() + offset);
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now() + offset), 1000);
        return () => window.clearInterval(timer);
    }, [offset]);
    return now;
}

/** The cup itself, open or next: what it is, how long is left and the way in. */
function Status({ cup, now, signedIn, onSignIn }: { cup: CupGameView; now: number; signedIn: boolean; onSignIn: () => void }) {
    const open = cup.current;
    const shown = open ?? cup.next;
    if (!shown) return null;
    const left = countdown(Date.parse(open ? open.endsAt : shown.startsAt), now);
    const start = cupStartLabel(shown);
    return <div className={`relative overflow-hidden rounded-2xl border px-5 py-6 sm:px-7 sm:py-7 ${open
        ? "border-gold-500/60 bg-[linear-gradient(120deg,#e5be7833,#e5be780d_60%)]" : "border-gold-500/35 bg-[linear-gradient(120deg,#e5be781f,#e5be7808_60%)]"}`}>
        <span aria-hidden="true" className="pointer-events-none absolute -right-3 top-1/2 hidden -translate-y-1/2 text-[9rem] leading-none opacity-15 sm:block">🏆</span>
        <div className="relative">
            <h2 className="text-xl font-bold sm:text-2xl">{cupTitles[cup.game]}</h2>
            <p className="mt-1 text-sm font-medium text-gold-400">{open ? t("Играе се сега, {cupHoursLabel}", { cupHoursLabel: cupHoursLabel(open) }) : t("{value}{value2} ч.", { value: start.charAt(0).toUpperCase(), value2: start.slice(1) })}</p>
            <p className="mt-5 text-4xl font-bold tabular-nums tracking-tight sm:text-5xl">{left || (open ? t("Приключва…") : t("Започва…"))}</p>
            <p className="mt-1 text-sm text-soft">{open ? t("до края") : t("до началото")}</p>
            {open && signedIn ? <a href={cupHref(cup.game)} className={`${compactPrimary} mt-6`}>{t("Играй в турнира")}</a>
                : !signedIn && <button type="button" onClick={onSignIn} className={`${compactPrimary} mt-6`}>{open ? t("Влез, за да играеш") : t("Влез, за да участваш")}</button>}
        </div>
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
            <span className="block font-medium">{final ? t("Завърши") : t("В момента си")} {ordinal(row.place)}</span>
            <span className="block text-xs tabular-nums text-muted">{t("{points} точки от {games} игри", { points: row.points, games: row.games })}</span>
        </span>
        <button type="button" disabled={!prepared} onClick={() => void share()}
            className={`${compactOutline} shrink-0`}>
            {shared === "copied" ? t("Копирано") : shared === "failed" ? t("Опитай пак") : t("Сподели")}
        </button>
    </div>;
}

export default function CupsPage() {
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

    const pushKey = usePushKey();
    const games = view?.games ?? [];
    const cup = games.find(item => item.game === game) ?? games[0];
    const shownId = cup?.current?.id ?? cup?.previous?.id;

    return (
        <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-16 text-ink">
            <SiteTopbar active="cups" />
            <div className="mx-auto max-w-md px-4 sm:max-w-2xl sm:px-7 lg:max-w-page lg:px-8">
                <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
                <h1 className={pageTitle}>{t("Седмични турнири")}</h1>

                {games.length > 1 && <div role="tablist" aria-label={t("Игра")} className="grid w-56 grid-cols-2 rounded-xl bg-black/25 p-1">
                    {games.map(item => (
                        <button key={item.game} type="button" role="tab" aria-selected={cup?.game === item.game} onClick={() => setGame(item.game)}
                            className={`min-h-9 cursor-pointer rounded-lg text-sm font-medium transition ${cup?.game === item.game
                                ? "bg-gold-500 text-felt-950 shadow" : "text-soft hover:text-ink"}`}>
                            {cupGameNames[item.game]}
                        </button>
                    ))}
                </div>}
                </div>

                <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
                <section aria-live="polite">
                    {view === undefined && <LoadingBlock className="py-12" />}
                    {view === null && <p className="py-12 text-center text-sm text-muted">{t("Турнирите не можаха да се заредят.")}</p>}
                    {view && (!view.enabled || !cup) && <p className="py-12 text-center text-sm text-muted">{t("В момента няма насрочени турнири.")}</p>}
                    {cup && <>
                        <Status cup={cup} now={now} signedIn={signedIn} onSignIn={() => setSignIn(true)} />
                        {signedIn && pushKey && <p className="mt-1"><a href="#/profile?notifications" className="inline-flex min-h-11 items-center text-sm font-medium text-gold-400 underline-offset-4 hover:underline">{t("Напомняй ми с известие")}</a></p>}
                        {cup.you && shownId && <YourResult game={cup.game} row={cup.you} final={!cup.current} />}

                        <h3 className="mb-2 mt-8 text-sm font-semibold text-soft">
                            {cup.current ? t("Класиране##cup") : cup.previous ? t("Последният турнир, {value}", { value: cupStartLabel(cup.previous).split(",")[0] }) : t("Класиране##cup")}
                        </h3>
                        {cup.standings.length === 0
                            ? <p className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm text-muted">
                                {cup.current ? t("Още никой не е завършил игра. Бъди първият!") : t("Още няма изигран турнир.")}
                            </p>
                            : <ol className="space-y-1">{cup.standings.map(row => <StandingRow key={`${row.place}-${row.name}`} row={row} />)}</ol>}
                    </>}
                </section>

                <section className="mt-10 rounded-2xl lg:mt-0 border border-white/[0.07] bg-white/[0.03] px-5 py-5 text-sm leading-6 text-soft">
                    <h2 className="text-base font-semibold text-ink">{t("Точки и награди")}</h2>
                    <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-gold-500">
                        <li>{t("Победа носи {win} точки, а всяка следваща поред – {streakWin}.", { win: cupPoints.win, streakWin: cupPoints.streakWin })}</li>
                        <li>{t("Първите трима получават трофей в профила.")}</li>
                    </ul>
                </section>
                </div>
                <SiteFooter />
            </div>
            {signIn && <AccountDialog initialMode="signIn" onClose={() => setSignIn(false)} />}
        </main>
    );
}
