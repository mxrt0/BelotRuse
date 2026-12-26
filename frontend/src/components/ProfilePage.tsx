import SiteTopbar from "./ui/SiteTopbar";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { changeDisplayName, changePassword, deleteAccount, downloadMyData, getAccessToken, loadAchievements, loadStats, removePhoto, saveVisibility, signOut, uploadPhoto, useAccount } from "../services/account";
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
import { gameLabels, isWin, matchDetails, resultLabel, scoreLine, shortDate, uncountedNote, winRate } from "../services/stats";
import type { GameKind, MatchStats, PlayerStats, RecentMatch } from "../services/stats";
import { achievementTexts, orderAchievements } from "../services/achievements";
import type { AchievementProgress } from "../services/achievements";
import AchievementBadge from "./ui/AchievementBadge";
import Sheet from "./ui/Sheet";
import AccountDialog from "./AccountDialog";
import DailyChallenge from "./DailyChallenge";
import ProfileNote from "./ProfileNote";
import NotificationSettings from "./NotificationSettings";
import { usePushKey } from "../services/push";
import { cleanName, nameChangeDate, nameChangeDays, nameLength, nameLimit, nameMin, nameNotAllowed } from "../services/playerName";
import { playerHash, visibilityChoices } from "../services/players";
import type { ProfileVisibility } from "../services/players";
import PlayerAvatar from "./PlayerAvatar";
import { useToast } from "./Toast";
import type { ToastTone } from "./Toast";
import { LoadingBlock } from "./ui/Loading";
import { listBlocked, onAchievements, unblockPlayer } from "../services/social";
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
    chart: <path d="M4 16V9m4 7V4m4 12v-5m4 5V7" />,
    shield: <><path d="M10 2.5 4 5v4.5c0 3.7 2.6 6.6 6 8 3.4-1.4 6-4.3 6-8V5Z" /><path d="m7.5 10 1.8 1.8 3.4-3.6" /></>,
    block: <><circle cx="10" cy="10" r="6.5" /><path d="m5.4 5.4 9.2 9.2" /></>,
    star: <path d="m10 3 2.100 4.500 4.900.600-3.600 3.400.900 4.900L10 14l-4.300 2.400.900-4.900L3 8.100l4.900-.600Z" />,
    bell: <><path d="M5.500 8a4.500 4.500 0 0 1 9 0c0 4.500 2 5.500 2 5.500h-13s2-1 2-5.500" /><path d="M8.500 16.500a1.700 1.700 0 0 0 3 0" /></>,
    pencil: <><path d="m4 16 .700-3.200L13.200 4.300a1.400 1.400 0 0 1 2 0l.500.500a1.400 1.400 0 0 1 0 2L7.200 15.300Z" /><path d="m11.800 5.700 2.500 2.500" /></>,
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

/** The photo in the edit panel: pick a new one, check it, save it, or remove it. */
function PhotoField({ notify }: { notify: Notify }) {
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

    return <div className="flex items-center gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-full ring-2 ring-gold-500/50">
            {pending
                ? <img src={pending.preview} alt="Новата снимка" className="h-full w-full object-cover" />
                : <PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} photo={account.photo} premium={account.premium} className="rounded-full" />}
        </div>
        <div className="min-w-0">
            <p className="text-sm font-semibold">Снимка</p>
            <p className="text-xs text-muted">Вижда се на мястото ти на масата.</p>
            <div className="-ml-4 mt-1 flex flex-wrap gap-x-1">
                {pending ? <>
                    <button type="button" disabled={busy} onClick={() => void save()} className={`${quiet} text-gold-400`}>{busy ? "Запазване…" : "Запази снимката"}</button>
                    <button type="button" disabled={busy} onClick={() => setPending(null)} className={quiet}>Отказ</button>
                </> : <>
                    <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={`${quiet} text-gold-400`}>{account.photo ? "Смени" : "Качи снимка"}</button>
                    {account.photo && <button type="button" disabled={busy} onClick={() => void remove()} className={quiet}>Премахни</button>}
                </>}
            </div>
        </div>
        <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={event => void choose(event)} />
    </div>;
}

/** The gold-framed header: who the player is, how far the next rank is, and totals over the three games. */
function Hero({ stats, onEdit }: { stats: PlayerStats | null | undefined; onEdit: () => void }) {
    const account = useAccount();
    const settings = useSettings();
    // The better of the two real ratings, so a Santase-only player still gets a rank.
    const best = Math.max(stats?.beloteRating?.rating ?? -1, stats?.santaseRating?.rating ?? -1);
    const next = best >= 0 ? nextRank(best) : null;
    const games = stats ? [stats.belote, stats.poker, stats.santase ?? { played: 0, wins: 0 }] : [];
    const total = { played: games.reduce((sum, game) => sum + game.played, 0), wins: games.reduce((sum, game) => sum + game.wins, 0) };
    const rate = winRate(total);
    return <section aria-label="Играч" className="rounded-2xl border border-gold-500/60 bg-[radial-gradient(ellipse_at_50%_40%,#1b6242,#12382a_50%,#101c18)] p-5 shadow-[0_18px_50px_#0007] lg:flex lg:items-center lg:gap-7">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
            <button type="button" onClick={onEdit} aria-label="Смени снимката" className="group relative size-20 shrink-0 cursor-pointer rounded-full ring-2 ring-gold-500 ring-offset-4 ring-offset-[#12382a] focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-gold-400 sm:size-24">
                <PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} photo={account.photo} premium={account.premium} className="rounded-full" />
                <span aria-hidden="true" className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-[#0f1b17] text-gold-400 ring-1 ring-gold-500/60 transition group-hover:bg-gold-500 group-hover:text-felt-950"><Icon name="camera" className="size-4" /></span>
            </button>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h2 className="max-w-full truncate text-2xl font-bold sm:text-3xl">{account.displayName || "Без име"}</h2>
                    {best >= 0 && <RankBadge rating={best} />}
                    {account.premium && <a href="#/premium" className="rounded-full border border-gold-500/50 bg-gold-500/15 px-2.5 py-0.5 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/25">👑 Премиум</a>}
                </div>
                {next ? <div className="mt-3 max-w-md">
                    <p className="text-xs text-soft"><span className="font-semibold tabular-nums text-ink">{best}</span> рейтинг, още <span className="font-semibold tabular-nums text-ink">{next.missing}</span> до {next.rank.name}</p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full border border-emerald-300/25 bg-black/35" role="progressbar" aria-label={`До ${next.rank.name}`}
                        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(next.progress * 100)}>
                        <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-gold-500" style={{ width: `${Math.max(4, next.progress * 100)}%` }} />
                    </div>
                </div> : stats && <p className="mt-2 text-sm text-soft">{best >= 0 ? "Стигна най-високия ранг." : "Играй белот или сантасе без ботове, за да получиш ранг."}</p>}
            </div>
        </div>
        {stats && <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-3 lg:mt-0">
            {[
                { label: "Изиграни", value: total.played, icon: "chart" as const },
                { label: "Победи", value: total.wins, detail: rate === null ? "" : `${rate}%`, icon: "trophy" as const },
                { label: "Рейтинг", value: best >= 0 ? best : "—", icon: "star" as const }
            ].map(item => <div key={item.label} className="min-w-0 rounded-xl border border-white/10 bg-black/25 px-3 py-3 sm:px-4 lg:min-w-36">
                <dt className="flex items-center gap-1.5 text-xs text-soft"><Icon name={item.icon} className="hidden size-4 text-gold-400 sm:block" />{item.label}</dt>
                <dd className="mt-1 truncate text-lg font-bold tabular-nums sm:text-2xl">{item.value}{"detail" in item && item.detail && <span className="ml-1.5 text-sm font-semibold text-soft max-[359px]:hidden sm:text-base">{item.detail}</span>}</dd>
            </div>)}
        </dl>}
    </section>;
}

function NameField({ notify }: { notify: Notify }) {
    const account = useAccount();
    const [name, setName] = useState(account.displayName);
    const [error, setError] = useState("");
    // While asking: the date of the change after this one.
    const [asking, setAsking] = useState("");
    const [busy, setBusy] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const chosen = cleanName(name);
    const locked = !!account.nameChangeAt;

    function submit(event: FormEvent) {
        event.preventDefault();
        if (chosen.length < nameMin) { setError(nameLength); return; }
        setAsking(nameChangeDate(new Date(Date.now() + nameChangeDays * 86_400_000)));
    }

    async function save() {
        setBusy(true);
        const problem = await changeDisplayName(chosen);
        setBusy(false);
        setAsking("");
        if (!problem) { setName(chosen); notify("ok", "Името е сменено."); return; }
        setError({
            length: nameLength, notAllowed: nameNotAllowed, taken: "Това име е заето. Избери друго.",
            tooSoon: "Вече си сменил(а) името си през последния месец.", failed: "Името не можа да се запази. Опитай отново."
        }[problem]);
        input.current?.focus();
    }

    return (
        <form onSubmit={submit}>
            <label htmlFor="profile-name" className="text-sm font-semibold">Име</label>
            <div className="mt-2 flex gap-2">
                <input ref={input} id="profile-name" maxLength={nameLimit} autoComplete="nickname" value={name} readOnly={locked || !!asking}
                    aria-invalid={!!error} aria-describedby={`profile-name-rule${error ? " profile-name-error" : ""}`}
                    onChange={event => { setName(event.target.value); setError(""); }} className={`${field} min-w-0 flex-1 read-only:text-muted aria-invalid:border-red-400`} />
                {!locked && !asking && <button type="submit" disabled={chosen === account.displayName} className={`${primary} min-h-12`}>Запази</button>}
            </div>
            {error && <p id="profile-name-error" role="alert" className="mt-1.5 text-sm text-red-300">{error}</p>}
            <p id="profile-name-rule" className="mt-1.5 text-xs leading-5 text-muted">{locked
                ? `Можеш да го смениш отново на ${nameChangeDate(account.nameChangeAt!)}.`
                : `Можеш да го сменяш веднъж на ${nameChangeDays} дни.`}</p>
            {asking && <div role="group" aria-labelledby="profile-name-confirm" className="mt-3 rounded-xl border border-gold-500/40 bg-gold-500/[0.07] p-4">
                <p id="profile-name-confirm" className="text-sm leading-6 text-ink">Ще се казваш <strong className="break-words">{chosen}</strong>. Следващата смяна е възможна на {asking}.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" autoFocus disabled={busy} onClick={() => void save()} className={primary}>{busy ? "Запазване…" : "Смени името"}</button>
                    <button type="button" disabled={busy} onClick={() => setAsking("")} className={quiet}>Отказ</button>
                </div>
            </div>}
        </form>
    );
}

/** Who may open the player's page. Saved as soon as it is picked. */
function VisibilityField({ notify }: { notify: Notify }) {
    const { publicId, visibility } = useAccount();
    const [busy, setBusy] = useState(false);
    if (!publicId) return null;
    async function choose(next: ProfileVisibility) {
        setBusy(true);
        const ok = await saveVisibility(next);
        setBusy(false);
        notify(ok ? "ok" : "error", ok ? "Запазено." : "Не можа да се запази. Опитай отново.");
    }
    return <fieldset disabled={busy}>
        <legend className="text-sm font-semibold">Кой може да отваря страницата ти</legend>
        <p className="text-xs leading-5 text-muted">На нея са рангът, победите, постиженията и местата ти в купи. <a href={playerHash(publicId)} className="text-gold-400 underline underline-offset-4">Виж я</a></p>
        <div className="mt-2 grid gap-2">
            {visibilityChoices.map(choice => <label key={choice.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 transition hover:border-white/20 has-checked:border-gold-500/60 has-checked:bg-gold-500/[0.08] has-focus-visible:outline-2 has-focus-visible:outline-gold-400">
                <input type="radio" name="visibility" value={choice.id} checked={(visibility ?? "players") === choice.id} onChange={() => void choose(choice.id)} className="size-4 shrink-0 accent-[#e5be78]" />
                <span><span className="block text-sm font-medium">{choice.label}</span><span className="block text-xs text-muted">{choice.hint}</span></span>
            </label>)}
        </div>
        <p className="mt-2 text-xs leading-5 text-muted">В класирането, купите и на масата името ти се вижда при всеки избор.</p>
    </fieldset>;
}

const gameArt: Record<GameKind, { cards: [string, string, string]; tile: string }> = {
    belote: { cards: ["J♣", "J♥", "J♠"], tile: "border-emerald-400/50 from-[#1a5a40] to-[#0f2c20]" },
    poker: { cards: ["K♠", "A♥", "A♠"], tile: "border-gold-500/60 from-[#5a3a22] to-[#2a1a12]" },
    santase: { cards: ["A♦", "Q♥", "K♥"], tile: "border-teal-300/45 from-[#17575a] to-[#0d2a2e]" }
};

function GameArt({ game }: { game: GameKind }) {
    const { cards, tile } = gameArt[game];
    return <span aria-hidden="true" className={`relative size-20 shrink-0 overflow-hidden rounded-xl border bg-gradient-to-br ${tile}`}>
        {cards.map((card, index) => <span key={card} style={{ transform: `translate(-50%, -50%) translateX(${(index - 1) * 15}px) rotate(${(index - 1) * 14}deg)` }}
            className={`absolute left-1/2 top-1/2 grid h-12 w-[34px] place-items-center rounded-[5px] border border-black/10 bg-[#fdf9ee] text-sm font-bold leading-none shadow-[0_3px_8px_#0007] ${/[♥♦]/.test(card) ? "text-[#be2940]" : "text-[#1a2433]"}`}>
            <span className="grid justify-items-center">{card[0]}<span className="text-base">{card[1]}{"\uFE0E"}</span></span>
        </span>)}
    </span>;
}

/** The win rate as a ring. The number is in the card's title, so this is decoration. */
function Ring({ percent }: { percent: number }) {
    return <svg viewBox="0 0 64 64" aria-hidden="true" className="size-16 shrink-0 -rotate-90" fill="none" strokeWidth="7">
        <circle cx="32" cy="32" r="27" stroke="#ffffff14" />
        {percent > 0 && <circle cx="32" cy="32" r="27" stroke="var(--color-gold-500)" pathLength={100} strokeDasharray={`${percent} 100`} />}
    </svg>;
}

const games = (count: number) => `${count} ${count === 1 ? "игра" : "игри"}`;

/** Win rate and real figures for one game. */
function GameCard({ game, stats, rating }: { game: GameKind; stats: MatchStats; rating?: PlayerRating | null }) {
    const rate = winRate(stats);
    const rows: [string, ReactNode][] = game === "poker"
        ? [["Първи места", stats.wins], ["Класиране", "По победи"]]
        : rating ? [["Рейтинг", rating.rating], ["Най-висок", rating.peak], ["Ранг", rankFor(rating.rating).name]]
            : [["Рейтинг", "След първия мач без ботове"]];
    return <section aria-labelledby={`stats-${game}`} className="flex min-w-0 flex-col rounded-2xl border border-white/[0.09] bg-[#14211c] p-4 shadow-[0_12px_32px_#0005]">
        <div className="flex items-center gap-4">
            <GameArt game={game} />
            <div className="min-w-0">
                <h3 id={`stats-${game}`} className="font-bold uppercase tracking-[0.03em]">{gameLabels[game]}</h3>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-gold-400">{rate === null ? "Няма игри" : `${rate}% победи`}</p>
                <p className="mt-0.5 text-xs tabular-nums text-muted">{rate === null ? "Изиграй една без ботове."
                    : game === "poker" ? games(stats.played) : `${games(stats.played)}, ${stats.wins} ${stats.wins === 1 ? "победа" : "победи"}, ${stats.played - stats.wins} ${stats.played - stats.wins === 1 ? "загуба" : "загуби"}`}</p>
            </div>
        </div>
        <div className="mt-4 flex flex-1 items-center gap-5 border-t border-white/[0.07] pt-4">
            <dl className="grid min-w-0 flex-1 gap-2 text-sm">
                {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3">
                    <dt className="text-muted">{label}</dt><dd className="text-right font-semibold tabular-nums">{value}</dd>
                </div>)}
            </dl>
            <Ring percent={rate ?? 0} />
        </div>
    </section>;
}

/** On the profile itself; the rest are in the "Всички постижения" pop-up. */
const firstAchievements = 6;

function AchievementItem({ item }: { item: AchievementProgress }) {
    const { title, text, icon } = achievementTexts[item.id];
    const done = !!item.earnedAt;
    return <li className={`flex items-center gap-3 rounded-xl border p-3 ${done ? "border-gold-500/30 bg-gold-500/[0.07]" : "border-white/[0.07] bg-white/[0.025]"}`}>
        <AchievementBadge icon={icon} earned={done} />
        <span className="min-w-0 flex-1">
            <span className={`block text-sm font-semibold ${done ? "" : "text-soft"}`}>{title}</span>
            <span className="block text-xs leading-4 text-muted">{text}</span>
            {item.earnedAt ? <span className="mt-1 block text-[11px] text-gold-400">Спечелено на {shortDate(item.earnedAt)}</span> : item.target > 1 && <span className="mt-1.5 flex items-center gap-2">
                <span aria-hidden="true" className="h-1 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-emerald-400" style={{ width: `${item.progress / item.target * 100}%` }} /></span>
                <span className="text-[11px] tabular-nums text-muted">{item.progress}/{item.target}</span>
            </span>}
        </span>
    </li>;
}

/** What the player earned and how far the rest are, and the cup places they won. */
function Achievements() {
    const [items, setItems] = useState<AchievementProgress[] | null | undefined>(undefined);
    const [all, setAll] = useState(false);
    const [awards, setAwards] = useState<CupAward[] | null>(null);
    useEffect(() => {
        let open = true;
        const load = () => void loadAchievements().then(list => { if (open) setItems(list && orderAchievements(list)); });
        load();
        void loadTrophies(getAccessToken()).then(list => { if (open) setAwards(list); });
        const stop = onAchievements(load);
        return () => { open = false; stop(); };
    }, []);
    const earned = items?.filter(item => item.earnedAt).length ?? 0;
    return <Panel title="Постижения" action={items && <span className="text-sm tabular-nums text-muted">{earned} от {items.length}</span>}>
        {items === undefined && <LoadingBlock className="py-6" />}
        {items === null && <p className="text-sm text-muted">Постиженията не можаха да се заредят.</p>}
        {items && <ul className="grid gap-2.5 sm:grid-cols-2">
            {items.slice(0, firstAchievements).map(item => <AchievementItem key={item.id} item={item} />)}
        </ul>}
        {items && items.length > firstAchievements && <button type="button" onClick={() => setAll(true)}
            className="mt-3 min-h-11 w-full cursor-pointer rounded-xl border border-white/10 text-sm font-medium text-soft transition hover:bg-white/5">
            Виж всички {items.length}
        </button>}
        {all && items && <Sheet title="Всички постижения" wide="extra" onClose={() => setAll(false)}>
            <div className="space-y-5">
                {([null, "belote", "poker", "santase"] as const).map(game => <section key={game ?? "all"}>
                    <h3 className="mb-2 text-sm font-semibold text-muted">{game ? gameLabels[game] : "Във всички игри"}</h3>
                    <ul className="grid gap-2.5 sm:grid-cols-2">
                        {items.filter(item => item.game === game).map(item => <AchievementItem key={item.id} item={item} />)}
                    </ul>
                </section>)}
            </div>
        </Sheet>}
        {items && <p className="mt-3 text-xs leading-5 text-muted">Игрите с ботове се броят само за „Първи стъпки“, купите и предизвикателствата.</p>}
        {!!awards?.length && <><h3 className="mt-5 text-sm font-semibold">Места в купи</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
                {awards.map(award => <li key={award.cupId} title={cupTitles[award.game]} className="rounded-full border border-gold-500/30 bg-gold-500/[0.07] px-3 py-1 text-xs">
                    <span aria-hidden="true">{award.place === 1 ? "🏆" : award.place === 2 ? "🥈" : "🥉"} </span>
                    <span className="font-semibold">{placeNames[award.place]}</span> <span className="text-muted">{cupGameNames[award.game]}, {cupDateLabel(award.startsAt)}</span>
                </li>)}
            </ul></>}
    </Panel>;
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
    return <section className="min-w-0 rounded-2xl border border-white/[0.09] bg-[#14211c] p-4 shadow-[0_12px_32px_#0005] sm:p-5">
        <div className="mb-3 flex min-h-10 items-center justify-between gap-3"><h2 className="font-bold uppercase tracking-[0.03em]">{title}</h2>{action}</div>
        {children}
    </section>;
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

/** The game cards, recent games and achievements. The numbers come from /api/profile/stats, the achievements from their own address. */
function StatsArea({ stats }: { stats: PlayerStats | null | undefined }) {
    if (stats === undefined) return <LoadingBlock className="py-10" />;
    if (stats === null) return <p className="rounded-2xl border border-white/[0.07] py-8 text-center text-sm text-muted">Статистиката не можа да се зареди.</p>;
    return <>
        <div>
            <div className="grid gap-4 lg:grid-cols-3">
                <GameCard game="belote" stats={stats.belote} rating={stats.beloteRating} />
                <GameCard game="poker" stats={stats.poker} />
                <GameCard game="santase" stats={stats.santase ?? { played: 0, wins: 0 }} rating={stats.santaseRating} />
            </div>
            <p className="mt-2 px-1 text-xs text-muted">Броят се само игри без ботове.</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
            <Panel title="Последни игри" action={<a href="#/leaderboard" className="inline-flex min-h-10 items-center text-sm font-medium text-gold-400 underline-offset-4 hover:underline">Класиране</a>}>
                {stats.recent.length === 0
                    ? <p className="text-sm leading-6 text-muted">Още няма завършени игри. Изиграй една докрай, докато си влязъл.</p>
                    : <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                        {stats.recent.map((match, index) => <RecentRow key={index} match={match} />)}
                    </ul>}
            </Panel>
            <Achievements />
        </div>
    </>;
}

function RecentRow({ match }: { match: RecentMatch }) {
    const score = scoreLine(match);
    const won = isWin(match);
    return <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 text-sm sm:grid-cols-[4.5rem_7.5rem_minmax(0,1fr)_auto_4.5rem]">
        <span className="font-medium">{gameLabels[match.game]}</span>
        <span className={`justify-self-end whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums sm:justify-self-start ${won ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : match.game === "poker" ? "border-white/10 bg-white/[0.05] text-soft" : "border-red-400/25 bg-red-400/10 text-red-300"}`}>
            {resultLabel(match)}{match.ratingChange != null && ` (${ratingChangeLabel(match.ratingChange)})`}
        </span>
        <span className="truncate text-xs text-muted sm:text-sm">{[matchDetails(match), uncountedNote(match)].filter(Boolean).join(", ")}</span>
        <span className="text-right text-xs tabular-nums text-muted">{shortDate(match.finishedAt)}</span>
        <span className="hidden justify-self-end rounded-md bg-white/[0.07] px-2 py-0.5 text-xs font-semibold tabular-nums empty:hidden sm:block">{score}</span>
    </li>;
}

/** People you blocked. Shown only when there is someone in it, so most players never see it. */
function NotificationsCard({ notify, settled }: { notify: Notify; settled: boolean }) {
    const pushKey = usePushKey();
    const card = useRef<HTMLDivElement>(null);
    // "#/profile?notifications" comes from the cups page. Again once the statistics above have their final height.
    useEffect(() => {
        if (pushKey && window.location.hash.endsWith("?notifications")) card.current?.scrollIntoView({ block: "center" });
    }, [pushKey, settled]);
    if (!pushKey) return null;
    return <div ref={card}><Card icon="bell" title="Известия на това устройство" hint="Идват, когато сайтът не е отворен.">
        <NotificationSettings pushKey={pushKey} notify={notify} />
    </Card></div>;
}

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
        if (!ok) return notify("error", "Не успяхме да отблокираме. Опитай отново.");
        setPeople(current => current?.filter(item => item.id !== person.id) ?? null);
        notify("ok", `Отблокирахме ${person.name}.`);
    }

    return (
        <Card icon="block" title="Блокирани" hint="Бързата игра не те събира с тях, а те не могат да те добавят или канят. Реакциите им са скрити.">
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
        if (!current) { notify("error", "Въведи сегашната парола."); return; }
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
                <PasswordField label="Повтори новата парола" autoComplete="new-password" value={repeat} onChange={setRepeat} />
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
        if (!ok) notify("error", "Данните не бяха изтеглени. Опитай отново.");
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
                        Профилът, снимката, настройките и статистиката ти ще бъдат изтрити завинаги. В историята на другите играчи игрите остават само с името, с което си играл(а).
                    </p>
                    <label className="mt-3 block text-xs text-[#c9d4cd]">Напиши <strong className="text-red-200">{confirmWord}</strong>, за да потвърдиш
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

const headerButton = "inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#1a2823] px-4 text-sm font-semibold text-ink transition hover:border-gold-500/50 hover:text-gold-400 focus-visible:outline-2 focus-visible:outline-gold-400 sm:flex-none";

export default function ProfilePage({ onBack }: { onBack: () => void }) {
    const account = useAccount();
    const [dialog, setDialog] = useState(false);
    const [toast, notify] = useToast();
    const [stats, setStats] = useState<PlayerStats | null | undefined>(undefined);
    const signedIn = account.status === "signedIn";
    useEffect(() => {
        if (!signedIn) return;
        let open = true;
        const load = () => void loadStats().then(next => { if (open) setStats(next); });
        load();
        // A game finished in another tab: the numbers change together with the achievements.
        const stop = onAchievements(load);
        return () => { open = false; stop(); };
    }, [signedIn]);
    // "#/profile?edit" comes from the note about the player's page and from the page itself.
    const [editing, setEditing] = useState(() => window.location.hash.endsWith("?edit"));

    useEffect(() => { window.scrollTo(0, 0); }, []);

    return (
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-28 text-[#f6f4eb]">
            <SiteTopbar />
            <div className={`mx-auto px-4 sm:px-7 ${signedIn ? "max-w-3xl lg:max-w-page lg:px-8" : "max-w-md"}`}>

                {account.status === "loading" && <LoadingBlock className="mt-16" />}
                {account.status === "off" && <p className="mt-16 text-center text-sm text-[#8fa197]">Профилите не са включени на този сайт. Можеш да играеш като гост.</p>}
                {account.status === "guest" && <div className="mt-10 flex flex-col items-center rounded-3xl border border-white/[0.07] bg-white/[0.03] px-6 py-10 text-center">
                    <span className="grid size-14 place-items-center rounded-2xl bg-[#e5be78]/10 text-[#e5be78]"><Icon name="user" className="size-7" /></span>
                    <h1 className="mt-4 text-xl font-semibold">Профил</h1>
                    <p className="mt-1.5 text-sm text-[#a9b8af]">Влез, за да видиш статистиката си.</p>
                    <button type="button" onClick={() => setDialog(true)} className={`${primary} mt-6 w-full`}>Вход</button>
                    {dialog && <AccountDialog onClose={() => setDialog(false)} />}
                </div>}
                {signedIn && <div className="space-y-4 pt-6 lg:pt-7">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold uppercase tracking-tight">Профил и статистика</h1>
                            <p className="mt-0.5 text-sm text-muted">Твоите игри, рейтинг и постижения.</p>
                        </div>
                        <div className="flex w-full gap-2 sm:w-auto">
                            <button type="button" onClick={() => setEditing(true)} className={headerButton}><Icon name="pencil" className="size-4" />Редактирай профила</button>
                            <button type="button" onClick={() => { void signOut(); onBack(); }} className={headerButton}><Icon name="logout" className="size-4" />Изход</button>
                        </div>
                    </div>
                    <ProfileNote onChoose={() => setEditing(true)} />
                    <Hero stats={stats} onEdit={() => setEditing(true)} />
                    <DailyChallenge />
                    <StatsArea stats={stats} />
                    <h2 className="px-1 pt-4 font-bold uppercase tracking-[0.03em]">Акаунт</h2>
                    <div className="space-y-4 lg:columns-2 lg:gap-4 lg:space-y-0 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid">
                    <PremiumLink />
                    <NotificationsCard notify={notify} settled={stats !== undefined} />
                    {account.passwordLogin ? <PasswordCard notify={notify} /> : <Card icon="lock" title="Вход">
                        <p className="text-sm leading-6 text-[#a9b8af]">{account.dev
                            ? "Тестов профил: влиза се само с име, без парола, и изчезва при рестарт на сървъра."
                            : "Влизаш с Google, затова профилът няма отделна парола. Паролата на Google се сменя от профила ти в Google."}</p>
                    </Card>}
                    <BlockedCard notify={notify} />
                    <DataCard notify={notify} onDeleted={onBack} />
                    </div>
                    {editing && <Sheet title="Редактирай профила" onClose={() => setEditing(false)}>
                        <div className="space-y-6"><PhotoField notify={notify} /><NameField notify={notify} /><VisibilityField notify={notify} /></div>
                    </Sheet>}
                </div>}
                <SiteFooter />
            </div>
            {toast}
        </main>
    );
}
