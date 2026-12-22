import SiteTopbar from "./ui/SiteTopbar";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { changePassword, deleteAccount, downloadMyData, getAccessToken, loadStats, removePhoto, saveDisplayName, signOut, uploadPhoto, useAccount } from "../services/account";
import { cupDateLabel, cupGameNames, cupTitles, loadTrophies, placeNames } from "../services/cups";
import type { CupAward } from "../services/cups";
import SiteFooter from "./ui/SiteFooter";
import RankBadge from "./ui/RankBadge";
import { nextRank, rankFor, ratingChangeLabel } from "../services/ranks";
import type { PlayerRating } from "../services/stats";
import { minPasswordLength } from "../services/accountText";
import { defaultLook } from "../services/appearance";
import { preparePhoto } from "../services/photo";
import type { PreparedPhoto } from "../services/photo";
import { useSettings } from "../services/settings";
import { gameLabels, isWin, matchDetails, resultLabel, scoreLine, shortDate, winRate } from "../services/stats";
import type { MatchStats, PlayerStats } from "../services/stats";
import AccountDialog from "./AccountDialog";
import PlayerAvatar from "./PlayerAvatar";
import { useToast } from "./Toast";
import type { ToastTone } from "./Toast";
import { LoadingBlock } from "./ui/Loading";
import { listBlocked, unblockPlayer } from "../services/social";
import type { FriendPerson } from "../services/friends";

type Notify = (tone: ToastTone, text: string) => void;

const field = "min-h-12 w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 text-[15px] text-[#f6f4eb] outline-none transition placeholder:text-[#8a9e93] hover:border-white/20 focus:border-[#e5be78]/70 focus:bg-white/[0.06] focus:ring-4 focus:ring-[#e5be78]/10";
const primary = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e5be78] px-5 text-sm font-semibold text-[#17241d] shadow-[0_6px_20px_#e5be7826] transition hover:bg-[#f0cd8b] active:scale-[0.98] disabled:cursor-default disabled:opacity-40 disabled:shadow-none";
const quiet = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-medium text-[#c9d4cd] transition hover:bg-white/5 disabled:cursor-default disabled:opacity-40";

const icons = {
    user: <path d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 7a6 6 0 0 1 12 0" />,
    lock: <><rect x="4" y="9" width="12" height="8" rx="2" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" /></>,
    camera: <><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h1.6l1.2-2h5.4l1.2 2h1.6A1.5 1.5 0 0 1 17 7.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5Z" /><circle cx="10" cy="10.8" r="2.8" /></>,
    logout: <><path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /><path d="m12 6.5 3.5 3.5-3.5 3.5M15.5 10H8" /></>,
    eye: <><path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" /><circle cx="10" cy="10" r="2.2" /></>,
    eyeOff: <><path d="M8.2 5.2A7.6 7.6 0 0 1 10 5c4.8 0 7.5 5 7.5 5a12 12 0 0 1-1.9 2.4M5.6 6.6A12.4 12.4 0 0 0 2.5 10s2.7 5 7.5 5a7.4 7.4 0 0 0 3.4-.8" /><path d="m3 3 14 14" /></>,
    back: <path d="M12.5 4.5 7 10l5.5 5.5" />,
    chart: <path d="M4 16V9m4 7V4m4 12v-5m4 5V7" />,
    shield: <><path d="M10 2.5 4 5v4.5c0 3.7 2.6 6.6 6 8 3.4-1.4 6-4.3 6-8V5Z" /><path d="m7.5 10 1.8 1.8 3.4-3.6" /></>,
    block: <><circle cx="10" cy="10" r="6.5" /><path d="m5.4 5.4 9.2 9.2" /></>,
    trophy: <><path d="M6.5 3.5h7v4a3.5 3.5 0 0 1-7 0Z" /><path d="M6.5 5H4a2 2 0 0 0 2.5 3M13.5 5H16a2 2 0 0 1-2.5 3M10 11v3m-3 2.5h6" /></>
};

function Icon({ name, className = "size-[18px]" }: { name: keyof typeof icons; className?: string }) {
    return <svg viewBox="0 0 20 20" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}

function Card({ icon, title, hint, children }: { icon: keyof typeof icons; title: string; hint?: string; children: ReactNode }) {
    return (
        <section className="rounded-3xl lg:rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-5 shadow-[0_1px_0_#ffffff0d_inset] sm:p-6">
            <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e5be78]/10 text-[#e5be78]"><Icon name={icon} /></span>
                <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold leading-9 text-[#f6f4eb]">{title}</h2>
                    {hint && <p className="-mt-1 text-xs leading-5 text-[#8fa197]">{hint}</p>}
                </div>
            </div>
            <div className="mt-5">{children}</div>
        </section>
    );
}

function Identity({ notify, rating, stats }: { notify: Notify; rating: number | null; stats: PlayerStats | null | undefined }) {
    const account = useAccount();
    const settings = useSettings();
    const [pending, setPending] = useState<PreparedPhoto | null>(null);
    const [busy, setBusy] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);

    async function choose(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
            setPending(await preparePhoto(file));
        } catch (failure) {
            notify("error", failure instanceof Error ? failure.message : "Снимката не може да се отвори.");
        }
    }

    async function save() {
        if (!pending) return;
        setBusy(true);
        const error = await uploadPhoto(pending.blob);
        setBusy(false);
        if (error) { notify("error", error); return; }
        setPending(null);
        notify("ok", "Снимката е запазена.");
    }

    async function remove() {
        setBusy(true);
        const error = await removePhoto();
        setBusy(false);
        notify(error ? "error" : "ok", error ?? "Снимката е премахната.");
    }

    return (
        <section className="flex flex-col items-center px-2 pb-2 pt-4 text-center lg:flex-row lg:gap-7 lg:rounded-2xl lg:border lg:border-gold-500/40 lg:bg-[radial-gradient(ellipse_at_55%_50%,#17503a,#12291f_55%,#111d19)] lg:p-6 lg:text-left">
            <div className="relative shrink-0">
                <div className="size-28 overflow-hidden rounded-full shadow-[0_0_0_4px_#0b1413,0_0_0_6px_#e5be7840,0_18px_40px_#00000080] sm:size-32">
                    {pending
                        ? <img src={pending.preview} alt="Новата снимка" className="h-full w-full object-cover" />
                        : <PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} photo={account.photo} premium={account.premium} className="rounded-full" />}
                </div>
                {!pending && <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}
                    aria-label={account.photo ? "Смени снимката" : "Качи снимка"} title={account.photo ? "Смени снимката" : "Качи снимка"}
                    className="absolute -bottom-0.5 -right-0.5 grid size-10 cursor-pointer place-items-center rounded-full border-4 border-[#0b1413] bg-[#e5be78] text-[#17241d] transition hover:scale-105 hover:bg-[#f0cd8b] disabled:opacity-50">
                    <Icon name="camera" className="size-[18px]" />
                </button>}
            </div>

            <div className="flex max-w-full flex-col items-center lg:min-w-0 lg:flex-1 lg:items-start">
            <h1 className="mt-5 max-w-full truncate lg:mt-0 lg:text-3xl text-2xl font-semibold tracking-tight">{account.displayName || "Без име"}</h1>
            {(rating !== null || account.premium) && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                {rating !== null && <RankBadge rating={rating} />}
                {account.premium && <a href="#/premium" className="rounded-full bg-[#e5be78]/15 px-2.5 py-1 text-xs font-semibold text-[#e5be78] ring-1 ring-[#e5be78]/30 transition hover:bg-[#e5be78]/25">👑 Премиум</a>}
            </div>}

            {pending ? <div className="mt-4 flex items-center gap-2">
                <button type="button" disabled={busy} onClick={() => setPending(null)} className={quiet}>Отказ</button>
                <button type="button" disabled={busy} onClick={() => void save()} className={primary}>{busy ? "Запазване…" : "Запази снимката"}</button>
            </div> : <p className="mt-1.5 text-xs text-[#8fa197]">
                {account.photo
                    ? <>Снимката се вижда на мястото ви на масата · <button type="button" disabled={busy} onClick={() => void remove()}
                        className="cursor-pointer font-medium text-[#c9d4cd] underline decoration-white/25 underline-offset-2 transition hover:text-white disabled:opacity-50">Премахни</button></>
                    : "Добавете снимка, която всички на масата ще виждат"}
            </p>}
            </div>
            {stats && <Summary stats={stats} rating={rating} />}
            <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={event => void choose(event)} />
        </section>
    );
}

/** The header's totals over the three games, desktop only; the cards below hold the same numbers per game. */
function Summary({ stats, rating }: { stats: PlayerStats; rating: number | null }) {
    const games = [stats.belote, stats.poker, stats.santase ?? { played: 0, wins: 0 }];
    const items = [
        { label: "Игри без ботове", value: games.reduce((sum, game) => sum + game.played, 0) },
        { label: "Победи", value: games.reduce((sum, game) => sum + game.wins, 0) },
        ...(rating !== null ? [{ label: "Най-добър рейтинг", value: rating }] : [])
    ];
    return <dl className="hidden shrink-0 gap-3 lg:flex">
        {items.map(item => <div key={item.label} className="min-w-32 rounded-xl border border-white/10 bg-black/25 px-4 py-3">
            <dt className="text-xs text-[#a9b8af]">{item.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{item.value}</dd>
        </div>)}
    </dl>;
}

function NameCard({ notify }: { notify: Notify }) {
    const account = useAccount();
    const [name, setName] = useState(account.displayName);
    const [busy, setBusy] = useState(false);
    const trimmed = name.trim();

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!trimmed) { notify("error", "Въведете име."); return; }
        setBusy(true);
        const result = await saveDisplayName(trimmed);
        setBusy(false);
        if (result === "saved") notify("ok", "Името е запазено.");
        else notify("error", result === "rejected" ? "Изберете друго име." : "Името не можа да се запази. Опитайте отново.");
    }

    return (
        <Card icon="user" title="Име в играта" hint="Попълва се, когато създавате или влизате в стая.">
            <form onSubmit={event => void submit(event)} className="flex gap-2">
                <input aria-label="Име в играта" maxLength={24} autoComplete="nickname" value={name}
                    onChange={event => setName(event.target.value)} className={`${field} min-w-0 flex-1`} />
                <button type="submit" disabled={busy || !trimmed || trimmed === account.displayName} className={`${primary} min-h-12`}>Запази</button>
            </form>
        </Card>
    );
}

/** Win rate, rating and rank for one game, from the real stats only. */
function GameCard({ title, stats, rating, accent, unrated }: {
    title: string; stats: MatchStats; rating?: PlayerRating | null; accent: string; unrated: string;
}) {
    const rate = winRate(stats);
    const next = rating ? nextRank(rating.rating) : null;
    return (
        <section className={`relative min-w-0 overflow-hidden rounded-3xl lg:rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.05] to-white/[0.015] p-5`}>
            <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-0.5 ${accent}`} />
            <div className="flex items-start justify-between gap-3">
                <h3 className="text-[15px] font-semibold text-[#f6f4eb]">{title}</h3>
                {rating && <RankBadge rating={rating.rating} />}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                    <p className="text-xs text-[#a9b8af]">Победи</p>
                    <p className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-[#f6f4eb]">
                        {rate ?? "—"}{rate !== null && <span className="ml-0.5 text-base font-medium text-[#8fa197]">%</span>}
                    </p>
                    <p className="mt-1.5 text-xs tabular-nums text-[#8fa197]">{stats.wins} от {stats.played} {stats.played === 1 ? "игра" : "игри"}</p>
                </div>
                <div>
                    <p className="text-xs text-[#a9b8af]">Рейтинг</p>
                    {rating ? <>
                        <p className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-[#f6f4eb]">{rating.rating}</p>
                        <p className="mt-1.5 text-xs tabular-nums text-[#8fa197]">Връх {rating.peak} · {rating.games} {rating.games === 1 ? "мач" : "мача"}</p>
                    </> : <p className="mt-1.5 text-xs leading-5 text-[#8fa197]">{unrated}</p>}
                </div>
            </div>
            {next && <div className="mt-4">
                <div className="h-1.5 overflow-hidden rounded-full bg-black/30" role="progressbar" aria-label={`До ${next.rank.name}`}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(next.progress * 100)}>
                    <div className="h-full rounded-full bg-[#e5be78] transition-[width] duration-700" style={{ width: `${Math.max(4, next.progress * 100)}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-[#8fa197]">Още <span className="tabular-nums text-[#c9d4cd]">{next.missing}</span> до {next.rank.name}</p>
            </div>}
            {rating && !next && <p className="mt-3 text-xs text-[#e5be78]">Най-високият ранг: {rankFor(rating.rating).name}.</p>}
        </section>
    );
}

const trophyColors = ["", "from-[#e5be78]/25 text-[#e5be78]", "from-[#c9d1d6]/20 text-[#c9d1d6]", "from-[#c08a5b]/25 text-[#d9a273]"];

/** "Постижения": top-three places in the weekly cups, the only achievements the site has. */
function Achievements() {
    const [awards, setAwards] = useState<CupAward[] | null>(null);
    useEffect(() => { void loadTrophies(getAccessToken()).then(setAwards); }, []);
    return <Card icon="trophy" title="Постижения" hint="Места в топ 3 на седмичните купи.">
        {awards === null ? <LoadingBlock className="py-4" />
            : awards.length === 0 ? <p className="text-sm leading-6 text-[#a9b8af]">
                Още няма. Влез в купа и завърши в първите трима. <a href="#/cups" className="font-medium text-[#e5be78] underline-offset-2 hover:underline">Виж купите</a>
            </p>
                : <ul className="flex gap-2 overflow-x-auto pb-1">
                    {awards.map(award => <li key={award.cupId}
                        className={`w-28 shrink-0 rounded-2xl bg-gradient-to-b to-transparent px-3 py-3 text-center ring-1 ring-white/[0.06] ${trophyColors[award.place]}`}>
                        <span aria-hidden="true" className="block text-2xl">{award.place === 1 ? "🏆" : award.place === 2 ? "🥈" : "🥉"}</span>
                        <span className="mt-1 block text-xs font-semibold">{placeNames[award.place]}</span>
                        <span className="block truncate text-[11px] text-[#c9d4cd]" title={cupTitles[award.game]}>{cupGameNames[award.game]}</span>
                        <span className="block text-[11px] tabular-nums text-[#8fa197]">{cupDateLabel(award.startsAt)}</span>
                    </li>)}
                </ul>}
    </Card>;
}

/** A row to the premium page: what it adds, or that it is on. */
function PremiumLink() {
    const account = useAccount();
    return <a href="#/premium" className={`flex items-center gap-3.5 rounded-3xl lg:rounded-2xl border px-5 py-4 transition ${account.premium
        ? "border-[#e5be78]/40 bg-[#e5be78]/[0.07] hover:bg-[#e5be78]/[0.11]" : "border-white/[0.07] bg-white/[0.03] hover:border-[#e5be78]/35"}`}>
        <span aria-hidden="true" className="text-2xl">👑</span>
        <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#f6f4eb]">{account.premium ? "Премиум е включен" : "Премиум"}</span>
            <span className="block text-xs text-[#a9b8af]">{account.premium ? "Виж до кога и управлявай абонамента." : "Още маси, анимирани емотикони и цялата история."}</span>
        </span>
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0 text-[#e5be78]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" /></svg>
    </a>;
}

const rateHint = "Още няма. Играй мач без ботове.";

/** The game cards, achievements and recent games. Every number comes from /api/profile/stats. */
function StatsArea({ stats }: { stats: PlayerStats | null | undefined }) {
    if (stats === undefined) return <LoadingBlock className="py-10" />;
    if (stats === null) return <p className="rounded-3xl border border-white/[0.07] py-8 text-center text-sm text-[#8fa197]">Статистиката не можа да се зареди.</p>;
    return <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3 lg:gap-4">
            <GameCard title="Белот" stats={stats.belote} rating={stats.beloteRating} accent="bg-[#e5be78]" unrated={rateHint} />
            <GameCard title="Покер" stats={stats.poker} accent="bg-[#d98a6a]" unrated="Покерът се класира по победи." />
            <GameCard title="Сантасе" stats={stats.santase ?? { played: 0, wins: 0 }} rating={stats.santaseRating} accent="bg-[#5fc4b0]" unrated={rateHint} />
        </div>
        <p className="px-1 text-xs text-[#8fa197]">Процентът брои само игри без ботове.</p>
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-4 lg:space-y-0">
        <div className="lg:order-last"><Achievements /></div>
        <Card icon="chart" title="Последни игри">
            {stats.recent.length === 0
                ? <p className="text-sm text-[#8fa197]">Още няма завършени игри. Изиграй една докрай, докато си влязъл.</p>
                : <ul className="divide-y divide-white/[0.05]">
                    {stats.recent.map((match, index) => {
                        const score = scoreLine(match);
                        return (
                            <li key={index} className="flex items-center gap-3 py-3">
                                <span className={`w-[5.25rem] shrink-0 rounded-lg px-2 py-1 text-center text-xs font-semibold ${isWin(match)
                                    ? "bg-emerald-400/10 text-emerald-300" : "bg-white/[0.05] text-[#a9b8af]"}`}>{resultLabel(match)}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm text-[#f6f4eb]">
                                        {gameLabels[match.game]}
                                        {score && <span className="ml-2 tabular-nums text-[#a9b8af]">{score}</span>}
                                    </p>
                                    <p className="truncate text-xs text-[#8fa197]">{matchDetails(match)}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                    {match.ratingChange != null && <p className={`text-xs font-semibold tabular-nums ${match.ratingChange >= 0
                                        ? "text-emerald-300" : "text-red-300"}`}>{ratingChangeLabel(match.ratingChange)}</p>}
                                    <p className="text-xs tabular-nums text-[#8fa197]">{shortDate(match.finishedAt)}</p>
                                    {match.hasBots && <p className="mt-0.5 text-[11px] text-[#93a99d]">с ботове</p>}
                                </div>
                            </li>
                        );
                    })}
                </ul>}
            <a href="#/leaderboard" className="mt-3 flex min-h-11 items-center justify-center rounded-xl text-sm font-medium text-[#e5be78] transition hover:bg-white/5">
                Виж класирането
            </a>
        </Card>
        </div>
    </div>;
}

/** People you blocked. Shown only when there is someone in it, so most players never see it. */
function BlockedCard({ notify }: { notify: Notify }) {
    const [people, setPeople] = useState<FriendPerson[] | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    useEffect(() => {
        let live = true;
        void listBlocked().then(list => { if (live) setPeople(list); });
        return () => { live = false; };
    }, []);
    if (!people?.length) return null;

    async function unblock(person: FriendPerson) {
        setBusy(person.id);
        const ok = await unblockPlayer(person.id);
        setBusy(null);
        if (!ok) return notify("error", "Не успяхме да отблокираме. Опитайте отново.");
        setPeople(current => current?.filter(item => item.id !== person.id) ?? null);
        notify("ok", `Отблокирахте ${person.name}.`);
    }

    return (
        <Card icon="block" title="Блокирани" hint="Бързата игра не ви събира, а те не могат да ви добавят или канят. Реакциите им са скрити.">
            <ul className="divide-y divide-white/[0.06]">
                {people.map(person => <li key={person.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="size-9 shrink-0"><PlayerAvatar avatar={person.avatar ?? undefined} color={person.color ?? undefined} photo={person.photo} className="rounded-full" /></span>
                    <span className="min-w-0 flex-1 truncate text-sm">{person.name}</span>
                    <button type="button" disabled={busy === person.id} onClick={() => void unblock(person)} className={quiet}>Отблокирай</button>
                </li>)}
            </ul>
        </Card>
    );
}

function PasswordField({ label, value, onChange, autoComplete, hint }: {
    label: string; value: string; onChange: (value: string) => void; autoComplete: string; hint?: string;
}) {
    const [visible, setVisible] = useState(false);
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#a9b8af]">{label}</span>
            <span className="relative block">
                <input type={visible ? "text" : "password"} autoComplete={autoComplete} value={value}
                    onChange={event => onChange(event.target.value)} className={`${field} pr-12`} />
                <button type="button" onClick={() => setVisible(shown => !shown)} aria-label={visible ? "Скрий паролата" : "Покажи паролата"}
                    className="absolute inset-y-0 right-1 my-auto grid size-10 cursor-pointer place-items-center rounded-lg text-[#8fa197] transition hover:text-[#f6f4eb]">
                    <Icon name={visible ? "eyeOff" : "eye"} />
                </button>
            </span>
            {hint && <span className="mt-1.5 block text-xs text-[#93a99d]">{hint}</span>}
        </label>
    );
}

function PasswordCard({ notify }: { notify: Notify }) {
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [repeat, setRepeat] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!current) { notify("error", "Въведете сегашната парола."); return; }
        if (next.length < minPasswordLength) { notify("error", `Новата парола трябва да е поне ${minPasswordLength} знака.`); return; }
        if (next !== repeat) { notify("error", "Новите пароли не съвпадат."); return; }
        setBusy(true);
        const error = await changePassword(current, next);
        setBusy(false);
        if (error) { notify("error", error); return; }
        setCurrent(""); setNext(""); setRepeat("");
        notify("ok", "Паролата е сменена.");
    }

    return (
        <Card icon="lock" title="Парола">
            <form noValidate onSubmit={event => void submit(event)} className="space-y-4">
                <PasswordField label="Сегашна парола" autoComplete="current-password" value={current} onChange={setCurrent} />
                <PasswordField label="Нова парола" autoComplete="new-password" value={next} onChange={setNext} hint={`Поне ${minPasswordLength} знака`} />
                <PasswordField label="Повторете новата парола" autoComplete="new-password" value={repeat} onChange={setRepeat} />
                <button type="submit" disabled={busy || !current || !next || !repeat} className={`${primary} mt-1 w-full`}>{busy ? "Момент…" : "Смени паролата"}</button>
            </form>
        </Card>
    );
}

const confirmWord = "ИЗТРИЙ";

function DataCard({ notify, onDeleted }: { notify: Notify; onDeleted: () => void }) {
    const [busy, setBusy] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [typed, setTyped] = useState("");

    async function download() {
        setBusy(true);
        const ok = await downloadMyData();
        setBusy(false);
        if (!ok) notify("error", "Данните не бяха изтеглени. Опитайте отново.");
    }

    async function remove() {
        setBusy(true);
        const error = await deleteAccount();
        setBusy(false);
        if (error) { notify("error", error); return; }
        onDeleted();
    }

    return (
        <Card icon="shield" title="Данни и профил" hint="Какво пазим и как, пише в Политиката за поверителност.">
            <div className="space-y-3">
                <button type="button" disabled={busy} onClick={() => void download()}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-white/10 text-sm font-medium text-[#f6f4eb] transition hover:bg-white/5 disabled:opacity-40">
                    Изтегли моите данни
                </button>
                {!confirming ? <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={`${quiet} w-full text-red-300 hover:text-red-200`}>
                    Изтрий профила
                </button> : <div className="rounded-2xl border border-red-400/25 bg-red-500/[0.06] p-4">
                    <p className="text-sm leading-6 text-red-100">
                        Профилът, снимката, настройките и статистиката ви ще бъдат изтрити завинаги. В историята на другите играчи игрите остават само с името, с което сте играли.
                    </p>
                    <label className="mt-3 block text-xs text-[#c9d4cd]">Напишете <strong className="text-red-200">{confirmWord}</strong>, за да потвърдите
                        <input value={typed} onChange={event => setTyped(event.target.value)} autoComplete="off" className={`${field} mt-2`} />
                    </label>
                    <div className="mt-3 flex gap-2">
                        <button type="button" disabled={busy} onClick={() => { setConfirming(false); setTyped(""); }} className={`${quiet} flex-1`}>Откажи</button>
                        <button type="button" disabled={busy || typed.trim().toUpperCase() !== confirmWord} onClick={() => void remove()}
                            className="min-h-11 flex-1 cursor-pointer rounded-xl bg-red-500/80 px-4 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-default disabled:opacity-40">
                            {busy ? "Момент…" : "Изтрий завинаги"}
                        </button>
                    </div>
                </div>}
            </div>
        </Card>
    );
}

export default function ProfilePage({ onBack }: { onBack: () => void }) {
    const account = useAccount();
    const [dialog, setDialog] = useState(false);
    const [toast, notify] = useToast();
    const [stats, setStats] = useState<PlayerStats | null | undefined>(undefined);
    const signedIn = account.status === "signedIn";
    useEffect(() => { if (signedIn) void loadStats().then(setStats); }, [signedIn]);
    // The header shows the better of the two real ratings, so a Santase-only player still gets a rank.
    const best = Math.max(stats?.beloteRating?.rating ?? -1, stats?.santaseRating?.rating ?? -1);

    useEffect(() => { window.scrollTo(0, 0); }, []);

    return (
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-28 text-[#f6f4eb]">
            <SiteTopbar />
            <div className={`mx-auto px-4 sm:px-7 ${signedIn ? "max-w-md sm:max-w-2xl lg:max-w-page lg:px-8" : "max-w-md"}`}>

                {account.status === "loading" && <LoadingBlock className="mt-16" />}
                {account.status === "off" && <p className="mt-16 text-center text-sm text-[#8fa197]">Профилите не са включени на този сайт. Можете да играете като гост.</p>}
                {account.status === "guest" && <div className="mt-10 flex flex-col items-center rounded-3xl border border-white/[0.07] bg-white/[0.03] px-6 py-10 text-center">
                    <span className="grid size-14 place-items-center rounded-2xl bg-[#e5be78]/10 text-[#e5be78]"><Icon name="user" className="size-7" /></span>
                    <h1 className="mt-4 text-xl font-semibold">Профил</h1>
                    <p className="mt-1.5 text-sm text-[#a9b8af]">Влезте, за да смените снимката, името или паролата си.</p>
                    <button type="button" onClick={() => setDialog(true)} className={`${primary} mt-6 w-full`}>Вход</button>
                    {dialog && <AccountDialog onClose={() => setDialog(false)} />}
                </div>}
                {signedIn && <div className="space-y-4 lg:pt-7">
                    <Identity notify={notify} rating={best >= 0 ? best : null} stats={stats} />
                    <StatsArea stats={stats} />
                    <h2 className="px-1 pt-4 text-sm font-semibold text-[#c9d4cd] lg:text-lg lg:text-ink">Акаунт</h2>
                    <div className="space-y-4 lg:columns-2 lg:gap-4 lg:space-y-0 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid">
                    <PremiumLink />
                    <NameCard notify={notify} />
                    {account.passwordLogin ? <PasswordCard notify={notify} /> : <Card icon="lock" title="Вход">
                        <p className="text-sm leading-6 text-[#a9b8af]">{account.dev
                            ? "Тестов профил: влиза се само с име, без парола, и изчезва при рестарт на сървъра."
                            : "Влизате с Google, затова профилът няма отделна парола. Паролата на Google се сменя от профила ви в Google."}</p>
                    </Card>}
                    <BlockedCard notify={notify} />
                    <DataCard notify={notify} onDeleted={onBack} />
                    </div>
                    <button type="button" onClick={() => { void signOut(); onBack(); }}
                        className="mt-2 flex min-h-12 w-full cursor-pointer lg:w-56 items-center justify-center gap-2 rounded-2xl border border-red-400/25 bg-red-500/[0.07] text-sm font-semibold text-red-300 transition hover:border-red-400/40 hover:bg-red-500/[0.14] hover:text-red-200">
                        <Icon name="logout" />
                        Изход
                    </button>
                </div>}
                <SiteFooter />
            </div>
            {toast}
        </main>
    );
}
