import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAccount } from "../services/account";
import { createLeague, deleteLeague, joinLeague, leaveLeague, leagueFromHash, leagueGameNames, leagueLimits, leagueLink, loadLeague, loadLeagues,
    removeMember, seasonName } from "../services/leagues";
import type { LeagueGame, LeagueView, LeaguesView } from "../services/leagues";
import { cupPoints } from "../services/cups";
import { brand } from "../services/brand";
import { track } from "../services/monitoring";
import AccountDialog from "./AccountDialog";
import PlayerAvatar from "./PlayerAvatar";
import StandingRow from "./ui/StandingRow";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import { Wordmark } from "./ui/Brand";

const gold = "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-[#e5be78] px-6 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-default disabled:opacity-60";
const outline = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-[#e5be78]/45 px-5 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10 disabled:opacity-60";
const quiet = "cursor-pointer text-xs font-medium text-[#8fa197] underline-offset-2 hover:text-rose-200 hover:underline disabled:opacity-60";

function useHashCode(): string | null {
    const [code, setCode] = useState(() => leagueFromHash(window.location.hash));
    useEffect(() => {
        const update = () => setCode(leagueFromHash(window.location.hash));
        window.addEventListener("hashchange", update);
        return () => window.removeEventListener("hashchange", update);
    }, []);
    return code;
}

/** A button that asks once more before doing something that can't be undone. */
function ConfirmButton({ label, confirm, onConfirm, disabled }: { label: string; confirm: string; onConfirm: () => void; disabled?: boolean }) {
    const [asking, setAsking] = useState(false);
    return asking
        ? <span className="inline-flex items-center gap-3">
            <button type="button" disabled={disabled} onClick={onConfirm} className={`${quiet} text-rose-200`}>{confirm}</button>
            <button type="button" onClick={() => setAsking(false)} className={quiet}>Отказ</button>
        </span>
        : <button type="button" disabled={disabled} onClick={() => setAsking(true)} className={quiet}>{label}</button>;
}

function CreateForm({ onCreated }: { onCreated: (code: string) => void }) {
    const [name, setName] = useState("");
    const [game, setGame] = useState<LeagueGame>("belote");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const { code } = await createLeague(name.trim(), game);
            track("league_created", { game });
            onCreated(code);
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Не стана.");
            setBusy(false);
        }
    };
    return <form onSubmit={event => void submit(event)} className="rounded-3xl border border-white/[0.08] bg-white/[0.03] px-5 py-5">
        <h2 className="text-base font-semibold">Нова лига</h2>
        <label className="mt-3 block text-xs text-[#a9b8af]" htmlFor="league-name">Име</label>
        <input id="league-name" value={name} onChange={event => setName(event.target.value)} maxLength={leagueLimits.nameMax} required
            minLength={leagueLimits.nameMin} placeholder="Петъчната компания" autoComplete="off"
            className="mt-1 w-full rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5 text-sm outline-none placeholder:text-[#6f8077] focus:border-[#e5be78]/60" />
        <div role="radiogroup" aria-label="Игра" className="mt-3 grid grid-cols-2 rounded-xl bg-black/25 p-1">
            {(["belote", "santase"] as const).map(item => <button key={item} type="button" role="radio" aria-checked={game === item}
                onClick={() => setGame(item)}
                className={`min-h-9 cursor-pointer rounded-lg text-sm font-medium transition ${game === item ? "bg-[#e5be78] text-[#17241d]" : "text-[#a9b8af] hover:text-[#f6f4eb]"}`}>
                {leagueGameNames[item]}
            </button>)}
        </div>
        {error && <p role="alert" className="mt-3 text-xs text-rose-200">{error}</p>}
        <button type="submit" disabled={busy || name.trim().length < leagueLimits.nameMin} className={`${gold} mt-4 w-full`}>
            {busy ? "Създаваме…" : "Създай лигата"}
        </button>
    </form>;
}

function LeagueList({ onOpen }: { onOpen: (code: string) => void }) {
    const [view, setView] = useState<LeaguesView | null | undefined>();
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        let current = true;
        loadLeagues().then(result => { if (current) setView(result); })
            .catch(failure => { if (current) { setView(null); setError(failure instanceof Error ? failure.message : null); } });
        return () => { current = false; };
    }, []);
    if (view === undefined) return <LoadingBlock className="py-12" />;
    if (view === null) return <p className="py-12 text-center text-sm text-[#8fa197]">{error ?? "Лигите не можаха да се заредят."}</p>;
    return <>
        {view.leagues.length === 0
            ? <p className="mt-6 rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm leading-6 text-[#a9b8af]">
                Още не си в лига. Помоли приятел, който има, за линк{view.canCreate ? " или създай своя." : "."}
            </p>
            : <ul className="mt-6 space-y-2">{view.leagues.map(league => <li key={league.code}>
                <a href={`#/leagues?code=${league.code}`} onClick={() => onOpen(league.code)}
                    className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3.5 transition hover:border-[#e5be78]/40">
                    <span aria-hidden="true" className="text-xl">{league.game === "belote" ? "♠" : "♥"}</span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{league.name}</span>
                        <span className="block text-xs text-[#8fa197]">
                            {leagueGameNames[league.game]}{league.isOwner ? ", твоя" : ""}{league.active ? "" : ", на пауза"}
                        </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-[#a9b8af] tabular-nums">
                        {league.place ? <><span className="text-base font-semibold text-[#f6f4eb]">{league.place}.</span> място<br />{league.points} т.</> : "без игри този месец"}
                    </span>
                </a>
            </li>)}</ul>}

        <div className="mt-8">
            {view.canCreate ? <CreateForm onCreated={onOpen} />
                : view.premium ? <p className="text-center text-xs text-[#8fa197]">Имаш {view.maxOwned} лиги, колкото е най-много.</p>
                    : <a href="#/premium" className="flex items-center gap-3.5 rounded-3xl border border-[#e5be78]/30 bg-[#e5be78]/[0.05] px-5 py-4 transition hover:bg-[#e5be78]/[0.09]">
                        <span aria-hidden="true" className="text-2xl">👑</span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">Създай своя лига с премиум</span>
                            <span className="block text-xs text-[#a9b8af]">Приятелите ти влизат и играят безплатно.</span>
                        </span>
                    </a>}
        </div>
    </>;
}

async function share(view: LeagueView, notify: (text: string) => void) {
    const url = leagueLink(view.code, window.location);
    track("league_shared", { game: view.game });
    if (navigator.share) {
        try { await navigator.share({ title: brand.name, text: `Влез в лигата „${view.name}“ (${leagueGameNames[view.game]}) в ${brand.name}.`, url }); return; }
        catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); notify("Линкът е копиран. Прати го на приятелите си."); }
    catch { notify(`Копирайте линка ръчно: ${url}`); }
}

function LeagueDetail({ code, onClose }: { code: string; onClose: () => void }) {
    const [view, setView] = useState<LeagueView | null | undefined>();
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const reload = useCallback(async () => {
        try { setView(await loadLeague(code)); setError(null); }
        catch (failure) { setView(null); setError(failure instanceof Error ? failure.message : null); }
    }, [code]);
    useEffect(() => {
        let current = true;
        loadLeague(code).then(result => { if (current) setView(result); })
            .catch(failure => { if (current) { setView(null); setError(failure instanceof Error ? failure.message : null); } });
        return () => { current = false; };
    }, [code]);
    const act = async (action: () => Promise<unknown>, after?: () => void) => {
        setBusy(true);
        setNote(null);
        try { await action(); if (after) after(); else await reload(); }
        catch (failure) { setNote(failure instanceof Error ? failure.message : "Не стана."); }
        finally { setBusy(false); }
    };

    if (view === undefined) return <LoadingBlock className="py-12" />;
    if (view === null) return <div className="py-12 text-center">
        <p className="text-sm text-[#8fa197]">{error ?? "Лигата не можа да се зареди."}</p>
        <button type="button" onClick={onClose} className={`${outline} mt-4`}>Моите лиги</button>
    </div>;

    const you = view.season?.standings.find(row => row.isYou);
    return <>
        <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight">{view.name}</h1>
        <p className="mt-1 text-center text-xs text-[#8fa197]">
            {leagueGameNames[view.game]}, {view.memberCount} {view.memberCount === 1 ? "човек" : "души"}, на {view.ownerName}
        </p>

        {!view.isMember ? <section className="mt-6 rounded-3xl border border-[#e5be78]/35 bg-[#e5be78]/[0.06] px-5 py-6 text-center">
            <p className="text-sm leading-6 text-[#c9d4cd]">Поканен си в частна лига. Играеш с останалите и се класираш в месечна таблица.</p>
            <button type="button" disabled={busy} onClick={() => void act(async () => { await joinLeague(view.code); track("league_joined", { game: view.game }); })}
                className={`${gold} mt-4`}>Влез в лигата</button>
        </section> : <section className="mt-6 rounded-3xl border border-[#e5be78]/35 bg-[#e5be78]/[0.06] px-5 py-6 text-center">
            {view.active
                ? <a href={`#/${view.game}?league=${view.code}`} className={gold}>Играй в лигата</a>
                : <p className="text-sm leading-6 text-[#f5e2b5]">
                    Лигата е на пауза, докато {view.isOwner ? "подновиш" : `${view.ownerName} поднови`} премиум. Таблицата се пази.
                    {view.isOwner && <><br /><a href="#/premium" className="underline underline-offset-2">Към премиум</a></>}
                </p>}
            <div className="mt-3">
                <button type="button" onClick={() => void share(view, setNote)} className={outline}>Покани приятели</button>
            </div>
        </section>}
        {note && <p role="status" className="mt-3 break-all text-center text-xs text-[#f5e2b5]">{note}</p>}

        {view.season && <section className="mt-8">
            <h2 className="mb-2 flex items-baseline justify-between text-sm font-semibold text-[#c9d4cd]">
                <span>{seasonName(view.season.startsAt)}</span>
                {you && <span className="text-xs font-normal text-[#8fa197]">ти си {you.place}.</span>}
            </h2>
            {view.season.standings.length === 0
                ? <p className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm text-[#8fa197]">Този месец още няма изиграна игра.</p>
                : <ol className="space-y-1">{view.season.standings.map(row => <StandingRow key={`${row.place}-${row.name}`} row={row} />)}</ol>}
            {view.champions.length > 0 && <p className="mt-3 text-center text-xs text-[#8fa197]">
                Миналия месец: {view.champions.map(row => `${row.place}. ${row.name}`).join(", ")}
            </p>}
        </section>}

        {view.isMember && <section className="mt-8">
            <h2 className="mb-2 text-sm font-semibold text-[#c9d4cd]">Членове ({view.members.length} от {leagueLimits.maxMembers})</h2>
            <ul className="divide-y divide-white/[0.06] rounded-2xl bg-white/[0.025]">
                {view.members.map(member => <li key={`${member.name}-${member.id ?? ""}`} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="size-8 shrink-0">
                        <PlayerAvatar avatar={member.avatar ?? undefined} color={member.color ?? undefined} photo={member.photo} className="rounded-full" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{member.name}{member.isOwner && <span className="ml-1.5 text-xs text-[#e5be78]">собственик</span>}</span>
                    {member.id && <ConfirmButton label="Махни" confirm="Махни го" disabled={busy}
                        onConfirm={() => void act(() => removeMember(view.code, member.id!))} />}
                </li>)}
            </ul>
            <div className="mt-4 text-center">
                {view.isOwner
                    ? <ConfirmButton label="Изтрий лигата" confirm="Изтрий завинаги, с таблиците" disabled={busy}
                        onConfirm={() => void act(() => deleteLeague(view.code), onClose)} />
                    : <ConfirmButton label="Напусни лигата" confirm="Напусни" disabled={busy}
                        onConfirm={() => void act(() => leaveLeague(view.code), onClose)} />}
            </div>
        </section>}

        <section className="mt-10 rounded-3xl border border-white/[0.07] bg-white/[0.03] px-5 py-5 text-sm leading-6 text-[#c9d4cd]">
            <h2 className="text-base font-semibold text-[#f6f4eb]">Как работи</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-[#e5be78]">
                <li>„Играй в лигата“ те слага на маса само с хора от лигата{view.game === "belote" ? ", поне двама, като празните места заемат ботове. Двама от лигата винаги са в различни отбори." : "."}</li>
                <li>Победа носи {cupPoints.win} точки, а победа веднага след победа — {cupPoints.streakWin}.</li>
                <li>Всеки месец таблицата започва отначало.</li>
                <li>Лигата е безплатна за членовете; собственикът ѝ има премиум.</li>
            </ul>
        </section>
    </>;
}

export default function LeaguesPage({ onBack }: { onBack: () => void }) {
    const account = useAccount();
    const code = useHashCode();
    const [signIn, setSignIn] = useState(false);
    useEffect(() => { window.scrollTo(0, 0); }, [code]);
    useEffect(() => { track("leagues_viewed"); }, []);
    const open = (next: string) => { window.location.hash = `#/leagues?code=${next}`; };
    const close = () => { window.location.hash = "#/leagues"; };

    return (
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] px-4 pb-16 text-[#f6f4eb] sm:px-7">
            <div className="mx-auto max-w-md">
                <header className="relative flex h-16 items-center justify-center">
                    <button type="button" onClick={code ? close : onBack} aria-label="Назад"
                        className="absolute left-0 grid size-10 cursor-pointer place-items-center rounded-full text-[#e5be78] transition hover:bg-white/5">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
                    </button>
                    <span className="text-lg font-bold"><Wordmark accent="text-[#e5be78]" /></span>
                </header>

                {account.status === "loading" ? <LoadingBlock className="py-12" />
                    : account.status === "off" ? <p className="py-12 text-center text-sm text-[#8fa197]">Лигите са за играчи с профил, а профилите още не са включени.</p>
                        : account.status === "guest" ? <section className="py-10 text-center">
                            <h1 className="text-2xl font-semibold tracking-tight">Частни лиги</h1>
                            <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-[#a9b8af]">Месечна таблица само за твоята компания. Влез в профила си, за да видиш лигите си{code ? " и да влезеш в тази" : ""}.</p>
                            <button type="button" onClick={() => setSignIn(true)} className={`${gold} mt-5`}>Вход</button>
                        </section>
                            : code ? <LeagueDetail key={code} code={code} onClose={close} />
                                : <>
                                    <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight">Частни лиги</h1>
                                    <p className="mx-auto mt-1.5 max-w-xs text-center text-xs leading-5 text-[#8fa197]">
                                        Месечна таблица само за твоята компания, с точките от купите.
                                    </p>
                                    <LeagueList onOpen={open} />
                                </>}
                <SiteFooter />
            </div>
            {signIn && <AccountDialog initialMode="signIn" onClose={() => setSignIn(false)} />}
        </main>
    );
}
