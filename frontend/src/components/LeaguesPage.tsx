import SiteTopbar from "./ui/SiteTopbar";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAccount } from "../services/account";
import { createLeague, deleteLeague, joinLeague, leaveLeague, leagueFromHash, leagueGameNames, leagueLimits, leagueLink, loadLeague, loadLeagues,
    removeMember, seasonName } from "../services/leagues";
import type { LeagueGame, LeagueView, LeaguesView } from "../services/leagues";
import { cupPoints } from "../services/cups";
import { brand } from "../services/brand";
import { track } from "../services/monitoring";
import PlayerAvatar from "./PlayerAvatar";
import StandingRow from "./ui/StandingRow";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import { SignInCard } from "./ui/EmptyState";
import { compactOutline, compactPrimary, pageTitle } from "./ui/styles";

const quiet = "cursor-pointer text-xs font-medium text-muted underline-offset-2 hover:text-rose-200 hover:underline disabled:opacity-60";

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
            setError(failure instanceof Error ? failure.message : "Нещо се обърка. Опитай отново.");
            setBusy(false);
        }
    };
    return <form onSubmit={event => void submit(event)} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-5">
        <h2 className="text-base font-semibold">Нова лига</h2>
        <label className="mt-3 block text-xs text-soft" htmlFor="league-name">Име</label>
        <input id="league-name" value={name} onChange={event => setName(event.target.value)} maxLength={leagueLimits.nameMax} required
            minLength={leagueLimits.nameMin} placeholder="Петъчна лига" autoComplete="off"
            className="mt-1 w-full rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5 text-sm outline-none placeholder:text-muted focus:border-gold-500/60" />
        <div role="radiogroup" aria-label="Игра" className="mt-3 grid grid-cols-2 rounded-xl bg-black/25 p-1">
            {(["belote", "santase"] as const).map(item => <button key={item} type="button" role="radio" aria-checked={game === item}
                onClick={() => setGame(item)}
                className={`min-h-9 cursor-pointer rounded-xl text-sm font-medium transition ${game === item ? "bg-gold-500 text-felt-950" : "text-soft hover:text-ink"}`}>
                {leagueGameNames[item]}
            </button>)}
        </div>
        {error && <p role="alert" className="mt-3 text-xs text-rose-200">{error}</p>}
        <button type="submit" disabled={busy || name.trim().length < leagueLimits.nameMin} className={`${compactPrimary} mt-4 w-full`}>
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
    if (view === null) return <p className="py-12 text-center text-sm text-muted">{error ?? "Лигите не можаха да се заредят."}</p>;
    return <>
        {view.leagues.length === 0
            ? <p className="mt-6 rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm leading-6 text-soft">
                Още не участваш в лига. Създай своя или влез с линк от приятел.
            </p>
            : <ul className="mt-6 space-y-2">{view.leagues.map(league => <li key={league.code}>
                <a href={`#/leagues?code=${league.code}`} onClick={() => onOpen(league.code)}
                    className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3.5 transition hover:border-gold-500/40">
                    <span aria-hidden="true" className="text-xl">{league.game === "belote" ? "♠" : "♥"}</span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{league.name}</span>
                        <span className="block text-xs text-muted">
                            {leagueGameNames[league.game]}{league.isOwner ? ", твоя" : ""}{league.active ? "" : ", на пауза"}
                        </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-soft tabular-nums">
                        {league.place ? <><span className="text-base font-semibold text-ink">{league.place}.</span> място<br />{league.points} т.</> : "няма игри този месец"}
                    </span>
                </a>
            </li>)}</ul>}

        <div className="mt-8">
            {view.canCreate ? <CreateForm onCreated={onOpen} />
                : view.premium ? <p className="text-center text-xs text-muted">Достигна максимума от {view.maxOwned} лиги.</p>
                    : <a href="#/premium" className="flex items-center gap-3.5 rounded-2xl border border-gold-500/30 bg-gold-500/[0.05] px-5 py-4 transition hover:bg-gold-500/[0.09]">
                        <span aria-hidden="true" className="text-2xl">👑</span>
                        <span className="min-w-0 flex-1 text-sm font-semibold">Създай своя лига с премиум</span>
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
    catch { notify(`Копирай линка ръчно: ${url}`); }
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
        catch (failure) { setNote(failure instanceof Error ? failure.message : "Нещо се обърка. Опитай отново."); }
        finally { setBusy(false); }
    };

    if (view === undefined) return <LoadingBlock className="py-12" />;
    if (view === null) return <div className="py-12 text-center">
        <p className="text-sm text-muted">{error ?? "Лигата не можа да се зареди."}</p>
        <button type="button" onClick={onClose} className={`${compactOutline} mt-4`}>Моите лиги</button>
    </div>;

    const you = view.season?.standings.find(row => row.isYou);
    return <>
        <h1 className={`${pageTitle} mt-6 text-center`}>{view.name}</h1>
        <p className="mt-1 text-center text-xs text-muted">
            {leagueGameNames[view.game]}, {view.memberCount} {view.memberCount === 1 ? "член" : "членове"}, създадена от {view.ownerName}
        </p>

        {!view.isMember ? <section className="mt-6 rounded-2xl border border-gold-500/35 bg-gold-500/[0.06] px-5 py-6 text-center">
            <p className="text-sm leading-6 text-soft">Имаш покана за тази частна лига.</p>
            <button type="button" disabled={busy} onClick={() => void act(async () => { await joinLeague(view.code); track("league_joined", { game: view.game }); })}
                className={`${compactPrimary} mt-4`}>Влез в лигата</button>
        </section> : <section className="mt-6 rounded-2xl border border-gold-500/35 bg-gold-500/[0.06] px-5 py-6 text-center">
            {view.active
                ? <a href={`#/${view.game}?league=${view.code}`} className={compactPrimary}>Играй в лигата</a>
                : <p className="text-sm leading-6 text-gold-400">
                    Лигата е на пауза, докато {view.isOwner ? "подновиш" : `${view.ownerName} поднови`} премиум. Класирането се запазва.
                    {view.isOwner && <><br /><a href="#/premium" className="underline underline-offset-2">Към премиум</a></>}
                </p>}
            <div className="mt-3">
                <button type="button" onClick={() => void share(view, setNote)} className={compactOutline}>Покани приятели</button>
            </div>
        </section>}
        {note && <p role="status" className="mt-3 break-all text-center text-xs text-gold-400">{note}</p>}

        {view.season && <section className="mt-8">
            <h2 className="mb-2 flex items-baseline justify-between text-sm font-semibold text-soft">
                <span>{seasonName(view.season.startsAt)}</span>
                {you && <span className="text-xs font-normal text-muted">{you.place}. място</span>}
            </h2>
            {view.season.standings.length === 0
                ? <p className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm text-muted">Още няма изиграни игри този месец.</p>
                : <ol className="space-y-1">{view.season.standings.map(row => <StandingRow key={`${row.place}-${row.name}`} row={row} />)}</ol>}
            {view.champions.length > 0 && <p className="mt-3 text-center text-xs text-muted">
                Миналия месец: {view.champions.map(row => `${row.place}. ${row.name}`).join(", ")}
            </p>}
        </section>}

        {view.isMember && <section className="mt-8">
            <h2 className="mb-2 text-sm font-semibold text-soft">Членове ({view.members.length} от {leagueLimits.maxMembers})</h2>
            <ul className="divide-y divide-white/[0.06] rounded-2xl bg-white/[0.025]">
                {view.members.map(member => <li key={`${member.name}-${member.id ?? ""}`} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="size-8 shrink-0">
                        <PlayerAvatar avatar={member.avatar ?? undefined} color={member.color ?? undefined} photo={member.photo} className="rounded-full" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{member.name}{member.isOwner && <span className="ml-1.5 text-xs text-gold-500">собственик</span>}</span>
                    {member.id && <ConfirmButton label="Махни" confirm="Потвърди" disabled={busy}
                        onConfirm={() => void act(() => removeMember(view.code, member.id!))} />}
                </li>)}
            </ul>
            <div className="mt-4 text-center">
                {view.isOwner
                    ? <ConfirmButton label="Изтрий лигата" confirm="Изтрий завинаги с класиранията" disabled={busy}
                        onConfirm={() => void act(() => deleteLeague(view.code), onClose)} />
                    : <ConfirmButton label="Напусни лигата" confirm="Напусни" disabled={busy}
                        onConfirm={() => void act(() => leaveLeague(view.code), onClose)} />}
            </div>
        </section>}

        <section className="mt-10 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-5 py-5 text-sm leading-6 text-soft">
            <h2 className="text-base font-semibold text-ink">Правила на лигата</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-gold-500">
                <li>Играеш само с членове на лигата{view.game === "belote" && ", а празните места заемат ботове"}.</li>
                <li>Победа носи {cupPoints.win} точки, а всяка следваща поред – {cupPoints.streakWin}.</li>
                <li>Класирането започва отначало всеки месец.</li>
            </ul>
        </section>
    </>;
}

export default function LeaguesPage() {
    const account = useAccount();
    const code = useHashCode();
    useEffect(() => { window.scrollTo(0, 0); }, [code]);
    useEffect(() => { track("leagues_viewed"); }, []);
    const open = (next: string) => { window.location.hash = `#/leagues?code=${next}`; };
    const close = () => { window.location.hash = "#/leagues"; };

    return (
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-16 text-ink">
            <SiteTopbar />
            <div className="mx-auto max-w-md px-4 sm:px-7 lg:max-w-2xl">
                {code && <button type="button" onClick={close}
                    className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-sm text-soft transition hover:bg-white/5 hover:text-ink">
                    <span aria-hidden="true">←</span> Всички лиги
                </button>}

                {account.status === "loading" ? <LoadingBlock className="py-12" />
                    : account.status === "off" ? <p className="py-12 text-center text-sm text-muted">Лигите не са достъпни в момента.</p>
                        : account.status === "guest" ? <SignInCard heading="h1" className="mt-6" title="Частни лиги"
                            text={code ? "Имаш покана за лига. Влез, за да се присъединиш." : "Месечни турнири с твоите приятели."} />
                            : code ? <LeagueDetail key={code} code={code} onClose={close} />
                                : <>
                                    <h1 className={`${pageTitle} mt-6 text-center`}>Частни лиги</h1>
                                    <LeagueList onOpen={open} />
                                </>}
                <SiteFooter />
            </div>
        </main>
    );
}
