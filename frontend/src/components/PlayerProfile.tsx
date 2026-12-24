import { useEffect, useState } from "react";
import { getAccessToken } from "../services/account";
import { achievementTexts } from "../services/achievements";
import { cupDateLabel, cupGameNames, placeNames } from "../services/cups";
import { requestResultText } from "../services/friends";
import { track } from "../services/monitoring";
import { loadPlayer } from "../services/players";
import type { PlayerRelation, PlayerView } from "../services/players";
import { requestFriend } from "../services/social";
import { gameLabels, winRate } from "../services/stats";
import type { GameKind, MatchStats } from "../services/stats";
import PlayerAvatar from "./PlayerAvatar";
import AchievementBadge from "./ui/AchievementBadge";
import { LoadingBlock } from "./ui/Loading";
import RankBadge from "./ui/RankBadge";

const button = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 disabled:cursor-default disabled:opacity-50";

function GameRow({ game, stats, rating }: { game: GameKind; stats: MatchStats; rating: number | null }) {
    const rate = winRate(stats);
    return <li className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/20 px-4 py-3">
        <span className="min-w-0">
            <span className="block font-semibold">{gameLabels[game]}</span>
            <span className="block text-xs tabular-nums text-muted">{rate === null ? "Няма игри" : `${stats.wins} ${stats.wins === 1 ? "победа" : "победи"} от ${stats.played} ${stats.played === 1 ? "игра" : "игри"}`}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
            {rate !== null && <span className="text-lg font-bold leading-6 tabular-nums text-gold-400">{rate}%</span>}
            {rating !== null && <span className="flex items-center gap-1.5 text-xs tabular-nums text-soft"><RankBadge rating={rating} />{rating}</span>}
        </span>
    </li>;
}

/** What can be done about being friends. The rules are the friends page's: a code, or a game played together. */
function FriendAction({ id, relation, onChange }: { id: string; relation: PlayerRelation; onChange: (relation: PlayerRelation) => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function ask() {
        setBusy(true);
        setError("");
        const result = await requestFriend({ playerId: id });
        setBusy(false);
        if (result === "accepted" || result === "alreadyFriends") { onChange("friends"); track("friend_added"); }
        else if (result === "requested" || result === "alreadyRequested") onChange("requested");
        else setError(result && result !== "notFound" ? requestResultText[result] : "Не успяхме да изпратим поканата. Опитай отново.");
    }
    if (relation === "you") return null;
    if (relation === "friends") return <p className="text-sm font-medium text-emerald-300">Приятели сте</p>;
    if (relation === "requested") return <p role="status" className="text-sm text-soft">Поканата за приятелство е изпратена.</p>;
    if (relation === "none") return <p className="text-pretty text-xs leading-5 text-muted">За да станете приятели, изиграйте игра заедно или си кажете кодовете за приятели.</p>;
    return <div>
        <button type="button" disabled={busy} onClick={() => void ask()} className={`${button} bg-gold-500 text-felt-950 hover:bg-gold-400`}>
            {relation === "incoming" ? "Приеми поканата за приятелство" : "Добави приятел"}
        </button>
        <p role="alert" className="mt-2 text-xs text-red-300 empty:hidden">{error}</p>
    </div>;
}

/** Another player's public page: on its own at #/player, and in a panel over the table. */
export default function PlayerProfile({ id, inPanel = false }: { id: string; inPanel?: boolean }) {
    const [player, setPlayer] = useState<PlayerView | "hidden" | null | undefined>(undefined);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let current = true;
        void loadPlayer(id, getAccessToken()).then(view => { if (current) setPlayer(view); });
        return () => { current = false; };
    }, [id, attempt]);

    if (player === undefined) return <LoadingBlock className="py-12" />;
    if (player === null) return <div className="py-10 text-center">
        <p className="text-sm text-soft">Профилът не можа да се зареди.</p>
        <button type="button" onClick={() => { setPlayer(undefined); setAttempt(count => count + 1); }} className={`${button} mt-4 border border-white/15 hover:bg-white/5`}>Опитай пак</button>
    </div>;
    if (player === "hidden") return <div className="py-10 text-center">
        <p className="font-semibold">Този профил не е достъпен</p>
        <p className="mx-auto mt-1.5 max-w-xs text-pretty text-sm leading-6 text-muted">Може да е скрит или вече да не съществува.</p>
    </div>;

    const Heading = inPanel ? "h3" : "h2";
    const earned = player.achievements.filter(item => item in achievementTexts);
    const best = Math.max(player.beloteRating ?? -1, player.santaseRating ?? -1);
    return <div className="grid gap-6">
        <header className={inPanel ? "flex items-center gap-4" : "flex flex-col items-center gap-4 rounded-2xl border border-gold-500/50 bg-[radial-gradient(ellipse_at_50%_30%,#1b6242,#12382a_55%,#101c18)] p-6 text-center sm:flex-row sm:text-left"}>
            <span className={`shrink-0 ${inPanel ? "size-16" : "size-24"}`}>
                <PlayerAvatar avatar={player.avatar ?? undefined} color={player.color ?? undefined} photo={player.photo} className="rounded-full" />
            </span>
            <div className="min-w-0 max-w-full flex-1">
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${inPanel ? "" : "justify-center sm:justify-start"}`}>
                    {/* The panel's own title is the name. */}
                    {!inPanel && <h1 className="max-w-full truncate text-2xl font-bold sm:text-3xl">{player.name}</h1>}
                    {best >= 0 && <RankBadge rating={best} />}
                </div>
                <div className="mt-2.5"><FriendAction id={id} relation={player.relation} onChange={relation => setPlayer({ ...player, relation })} /></div>
            </div>
        </header>

        <section>
            <Heading className="mb-2.5 text-sm font-semibold">Игри</Heading>
            <ul className={`grid gap-2.5 ${inPanel ? "" : "lg:grid-cols-3"}`}>
                <GameRow game="belote" stats={player.belote} rating={player.beloteRating} />
                <GameRow game="poker" stats={player.poker} rating={null} />
                <GameRow game="santase" stats={player.santase} rating={player.santaseRating} />
            </ul>
            <p className="mt-2 text-xs text-muted">Броят се само игри без ботове.</p>
        </section>

        <section>
            <Heading className="mb-2.5 text-sm font-semibold">Постижения <span className="font-normal tabular-nums text-muted">{earned.length} от {Object.keys(achievementTexts).length}</span></Heading>
            {earned.length === 0 ? <p className="text-sm text-muted">Още няма спечелени.</p>
                : <ul className={`grid gap-2 ${inPanel ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
                    {earned.map(item => <li key={item} className="flex min-w-0 items-center gap-3 rounded-xl border border-gold-500/25 bg-gold-500/[0.06] p-2.5">
                        <AchievementBadge icon={achievementTexts[item].icon} earned className="size-10" />
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">{achievementTexts[item].title}</span>
                            <span className="block text-xs leading-4 text-muted">{achievementTexts[item].text}</span>
                        </span>
                    </li>)}
                </ul>}
        </section>

        {player.cups.length > 0 && <section>
            <Heading className="mb-2.5 text-sm font-semibold">Места в купи</Heading>
            <ul className="flex flex-wrap gap-2">
                {player.cups.map(cup => <li key={cup.cupId} className="rounded-full border border-gold-500/30 bg-gold-500/[0.07] px-3 py-1 text-xs">
                    <span aria-hidden="true">{cup.place === 1 ? "🏆" : cup.place === 2 ? "🥈" : "🥉"} </span>
                    <span className="font-semibold">{placeNames[cup.place]}</span> <span className="text-muted">{cupGameNames[cup.game]}, {cupDateLabel(cup.startsAt)}</span>
                </li>)}
            </ul>
        </section>}
    </div>;
}
