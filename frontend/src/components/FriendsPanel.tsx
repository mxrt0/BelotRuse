import { useId } from "react";
import { useAccount } from "../services/account";
import { groupFriends, presenceLabel } from "../services/friends";
import { tableHash } from "../services/invite";
import { useSocial } from "../services/social";
import PlayerAvatar from "./PlayerAvatar";
import { SkeletonRows } from "./ui/Loading";
import { t } from "../services/i18n";

const shownFriends = 8;

/**
 * "Твоите приятели" beside a game's lobby: who is at a table, online or offline (from the social hub),
 * with a link to sit with a friend who waits at a table, or to watch one who plays. Nothing for sites
 * without accounts; one line for guests.
 */
export default function FriendsPanel({ className = "" }: { className?: string }) {
    const titleId = useId();
    const account = useAccount();
    const social = useSocial();
    if (account.status === "off" || account.status === "loading") return null;

    const frame = (body: React.ReactNode, count?: number) => <section aria-labelledby={titleId}
        className={`rounded-2xl border border-white/[0.08] bg-felt-900/90 p-4 shadow-[0_12px_32px_#0005] ${className}`}>
        <div className="flex items-baseline justify-between gap-3">
            <h2 id={titleId} className="text-sm font-semibold text-ink">
                {t("Твоите приятели")}{count ? <span className="ml-1.5 text-xs font-normal tabular-nums text-muted">{count}</span> : null}
            </h2>
            {account.status === "signedIn" && <a href="#/friends" className="inline-flex min-h-10 items-center text-xs text-soft underline decoration-line underline-offset-4 transition hover:text-gold-400">{t("Всички")}</a>}
        </div>
        {body}
    </section>;

    if (account.status === "guest")
        return frame(<p className="mt-2 text-sm leading-6 text-muted">
            <a href="#/friends" className="text-soft underline decoration-line underline-offset-4 hover:text-gold-400">{t("Влез##account")}</a>{t(", за да виждаш приятелите си.")}
        </p>);
    if (!social.loaded) return frame(<div className="mt-3"><SkeletonRows count={2} className="h-11" /></div>);

    const friends = social.data?.friends ?? [];
    if (friends.length === 0)
        return frame(<p className="mt-2 text-sm leading-6 text-muted">
            {t("Още нямаш приятели.")} <a href="#/friends" className="text-soft underline decoration-line underline-offset-4 hover:text-gold-400">{t("Добави приятел")}</a> {t("с неговия код.")}
        </p>);

    const groups = groupFriends(friends, social.presence);
    const ordered = [...groups.playing, ...groups.online, ...groups.offline].slice(0, shownFriends);
    return frame(<ul className="mt-2 grid gap-0.5">
        {ordered.map(friend => {
            const status = social.presence[friend.id];
            const state = status?.state ?? "offline";
            const table = state === "playing" && status?.game && status.roomCode ? { game: status.game, code: status.roomCode, started: status.started } : null;
            return <li key={friend.id} className="flex min-h-12 items-center gap-3">
                <span className="relative size-9 shrink-0">
                    <PlayerAvatar avatar={friend.avatar ?? undefined} color={friend.color ?? undefined} photo={friend.photo}
                        className={`rounded-full ${state === "offline" ? "opacity-60 saturate-50" : ""}`} />
                    <span aria-hidden="true" className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-felt-900 ${state === "playing" ? "bg-gold-400" : state === "online" ? "bg-emerald-400" : "bg-white/25"}`} />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{friend.name}</span>
                    <span className={`block truncate text-xs ${state === "playing" ? "text-gold-400" : state === "online" ? "text-emerald-300" : "text-muted"}`}>{presenceLabel(status)}</span>
                </span>
                {table && <a href={tableHash(table.game, table.code, table.started ? "watch" : "join")}
                    aria-label={t("{word} на {name}", { word: table.started ? t("Наблюдавай масата") : t("Влез в масата"), name: friend.name })}
                    className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-gold-500/45 px-3 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10">
                    {table.started ? t("Наблюдавай") : t("Влез")}
                </a>}
            </li>;
        })}
    </ul>, friends.length);
}
