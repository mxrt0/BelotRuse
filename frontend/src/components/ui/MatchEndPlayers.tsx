import { useState } from "react";
import type { ReactNode } from "react";
import { requestResultText } from "../../services/friends";
import type { FriendRequestResult } from "../../services/friends";
import { track } from "../../services/monitoring";
import type { RematchView } from "../../services/rematch";
import { requestFriend, useSocial } from "../../services/social";
import { t } from "../../services/i18n";
import PlayerAvatar from "../PlayerAvatar";
import RankBadge from "./RankBadge";

export interface EndPlayer {
    seat: string; name: string; isBot?: boolean; isHost?: boolean; avatar?: string; color?: string; photo?: string | null;
    isPremium?: boolean; rating?: number | null; playerId?: string | null;
    /** A blocked player: no friend request. */
    blocked?: boolean;
}
export interface EndTeam { label?: string; score?: number; won: boolean; players: EndPlayer[]; winner?: string }

const done: (FriendRequestResult | "failed")[] = ["requested", "accepted", "alreadyRequested", "alreadyFriends"];

/** Who played, on which side and with what score; who wants a rematch; and a request to anyone who isn't a friend yet. */
export default function MatchEndPlayers({ teams, mySeat, rematch, children }: {
    teams: EndTeam[];
    mySeat: string | null;
    rematch: RematchView | null;
    /** The rematch controls under the players. */
    children?: ReactNode;
}) {
    const { data } = useSocial();
    const [sent, setSent] = useState<Record<string, FriendRequestResult | "failed">>({});
    const [busy, setBusy] = useState(false);
    const known = new Set(data ? [...data.friends, ...data.outgoing].map(person => person.playerId) : []);
    const canAdd = (player: EndPlayer) => mySeat !== null && !!data && !player.isBot && !player.blocked && player.seat !== mySeat &&
        !!player.playerId && (!!sent[player.playerId] || !known.has(player.playerId));
    const anyToAdd = teams.some(team => team.players.some(canAdd));
    const last = Object.values(sent).at(-1);

    const add = async (id: string) => {
        setBusy(true);
        const result = await requestFriend({ playerId: id });
        if (result === "accepted") track("friend_added");
        setSent(current => ({ ...Object.fromEntries(Object.entries(current).filter(([other]) => other !== id)), [id]: result ?? "failed" }));
        setBusy(false);
    };

    /** `named`: a team of one already has the name above its score. */
    const tile = (player: EndPlayer, crowned: boolean, named: boolean) => {
        const agreed = !!rematch?.agreed.includes(player.seat);
        const asked = done.includes(sent[player.playerId ?? ""]);
        return <li key={player.seat} className="flex w-[4.25rem] max-[359px]:w-14 min-w-0 flex-col items-center sm:w-20">
            <span className="relative block size-14 max-[359px]:size-12 sm:size-16">
                <PlayerAvatar avatar={player.isBot ? "robot" : player.avatar} color={player.color} photo={player.photo} premium={player.isPremium} className="rounded-full" />
                {crowned && <span aria-hidden="true" className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-xl">👑</span>}
                {player.rating != null && <RankBadge rating={player.rating} variant="pip" className="absolute -left-1 bottom-0" />}
                {rematch && !player.isBot && <span role="img" aria-label={agreed ? t("Иска реванш") : t("Още няма отговор")}
                    className={`absolute -right-1 bottom-0 grid size-6 place-items-center rounded-full ring-2 ring-felt-900 ${agreed ? "bg-emerald-400 text-felt-950" : "bg-felt-700 text-ink"}`}>
                    <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        {agreed ? <path d="m4.5 10.5 3.500 3.500 7.500-8" /> : <path d="M4.500 10h.01M10 10h.01M15.500 10h.01" />}
                    </svg>
                </span>}
            </span>
            {!named && <span className="mt-2 w-full truncate text-center text-xs font-semibold sm:text-sm">{player.seat === mySeat ? t("Ти") : player.name}</span>}
            {anyToAdd && <span className="mt-1 grid size-11 place-items-center">
                {canAdd(player) && <button type="button" disabled={busy || asked} onClick={() => void add(player.playerId!)}
                    aria-label={asked ? t("Поканата до {name} е изпратена", { name: player.name }) : t("Добави {name} като приятел", { name: player.name })}
                    title={t("Добави приятел")}
                    className="grid size-11 cursor-pointer place-items-center rounded-full border border-gold-500/45 text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-default disabled:border-emerald-400/40 disabled:text-emerald-300">
                    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="8" cy="7" r="3" /><path d="M2.500 16.500a5.500 5.500 0 0 1 11 0" />{asked ? <path d="m13.500 8.500 1.700 1.700 3-3.400" /> : <path d="M15.800 6v5M13.300 8.500h5" />}
                    </svg>
                </button>}
            </span>}
        </li>;
    };

    return <section aria-label={t("Играчи")} className="mt-5 rounded-2xl border border-gold-500/35 bg-felt-900/90 p-3 shadow-[0_16px_44px_#0006] sm:p-5">
        <div className={teams.length > 1 ? "grid grid-cols-2 divide-x divide-white/10" : ""}>
            {teams.map((team, index) => <div key={index} className="min-w-0 px-1 text-center">
                {team.score !== undefined && <p className={team.won ? "text-gold-400" : "text-soft"}>
                    <span className="block truncate text-sm font-semibold">{team.label}</span>
                    <span className="block text-4xl font-extrabold leading-tight tabular-nums sm:text-5xl">{team.score}</span>
                </p>}
                <ul className={`flex flex-wrap justify-center gap-x-1.5 gap-y-4 sm:gap-x-4 ${team.score !== undefined ? "mt-3" : "mt-4"}`}>
                    {team.players.map(player => tile(player, team.winner === player.seat, team.score !== undefined && team.players.length === 1))}
                </ul>
            </div>)}
        </div>
        {last && <p role="status" className="mt-2 text-center text-xs text-soft">
            {last === "failed" ? t("Поканата не беше изпратена. Опитай пак.") : last === "notFound" ? t("Този играч не може да бъде добавен.") : requestResultText[last]}
        </p>}
        {children && <div className="mt-4 flex flex-col items-center gap-2.5 border-t border-white/10 pt-3">{children}</div>}
    </section>;
}
