import { useState } from "react";
import { useAccount } from "../services/account";
import { useSocial } from "../services/social";
import { filterRooms, joinLabel, sortRooms, type PublicRoom, type RoomFilter, type RoomOrder } from "../services/publicRooms";
import { tableRuleChoices, tableRulesNames } from "../services/ruleSets";
import { createLabels, type GameSection } from "../services/siteNav";
import RoomCard, { filterChip, roomActionPrimary, roomActionSecondary, roomGrid, WatchIcon } from "./RoomCard";
import { LogoMark } from "./ui/Brand";
import { SkeletonRows } from "./ui/Loading";

const baseFilters: { id: RoomFilter; label: string }[] = [
    { id: "all", label: "Всички маси" },
    { id: "playing", label: "В игра" }
];

const gameNames: Record<GameSection, string> = { belote: "белот", poker: "покер", santase: "сантасе" };

/**
 * A game's public tables in its lobby: search, filter chips and room cards.
 * Joining goes through the entry screen's own checks (a name first), watching needs nothing.
 */
export default function RoomBrowser({ game, rooms, busy, onJoin, onWatch, onCreate }: {
    game: GameSection;
    rooms: PublicRoom[] | null;
    busy: boolean;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    onCreate: () => void;
}) {
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<RoomFilter | "friends">("all");
    const [order, setOrder] = useState<RoomOrder>("newest");
    const [hideFull, setHideFull] = useState(false);
    const { status } = useAccount();
    const { presence } = useSocial();
    const filters: { id: RoomFilter | "friends"; label: string }[] = [
        ...baseFilters,
        ...(status === "signedIn" ? [{ id: "friends" as const, label: "С приятели" }] : []),
        ...(game === "belote" ? tableRuleChoices.map(id => ({ id, label: tableRulesNames[id] })) : [])
    ];
    const friendRooms = new Set(Object.values(presence).filter(friend => friend.game === game).map(friend => friend.roomCode));
    const shown = rooms && sortRooms(filterRooms(rooms, query, filter === "friends" ? "all" : filter)
        .filter(room => (filter !== "friends" || friendRooms.has(room.code)) && (!hideFull || room.joinable)), order);

    return <section aria-labelledby="room-browser-title" className="min-w-0">
        <div className="flex items-baseline gap-2">
            <h2 id="room-browser-title" className="text-lg font-semibold lg:text-xl">Публични маси</h2>
            {rooms && rooms.length > 0 && <span className="text-sm tabular-nums text-muted">{rooms.length}</span>}
        </div>

        {rooms && rooms.length > 0 && <div className="mt-3 grid grid-cols-1 gap-3">
            <div className="flex items-center justify-between gap-3">
            <label className="relative block min-w-0 flex-1 lg:max-w-md">
                <span className="sr-only">Търси маса</span>
                <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3 3" /></svg>
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Търси маса или играч…"
                    className="min-h-11 w-full rounded-xl border border-white/10 bg-black/25 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-gold-500/60" />
            </label>
            <label className="relative shrink-0">
                <span className="sr-only">Подреди</span>
                <select value={order} onChange={event => setOrder(event.target.value as RoomOrder)}
                    className="min-h-11 cursor-pointer appearance-none rounded-xl border border-white/10 bg-[#14211c] pl-3.5 pr-9 text-sm font-medium text-ink outline-none transition hover:border-white/20 focus:border-gold-500/60">
                    <option value="newest">Най-нови</option>
                    <option value="fullest">По запълненост</option>
                </select>
                <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg>
            </label>
            </div>
            <div className="flex flex-col gap-2 border-y border-white/[0.06] py-3 xl:flex-row xl:items-center xl:justify-between">
            <div role="radiogroup" aria-label="Покажи" className="-mx-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
                {filters.map(item => <button key={item.id} type="button" role="radio" aria-checked={filter === item.id} onClick={() => setFilter(item.id)}
                    className={filterChip}>
                    {item.label}
                </button>)}
            </div>
            <label className="flex min-h-10 shrink-0 cursor-pointer items-center justify-between gap-3 text-sm text-soft">
                Скрий пълните
                <input type="checkbox" role="switch" checked={hideFull} onChange={event => setHideFull(event.target.checked)} className="peer sr-only" />
                <span aria-hidden="true" className="relative h-6 w-10 rounded-full bg-white/15 transition peer-checked:bg-emerald-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-400 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4 motion-reduce:after:transition-none" />
            </label>
            </div>
        </div>}

        <div className="mt-4" aria-live="polite">
            {shown === null ? <SkeletonRows count={1} className="h-52 lg:h-[26rem]" />
                : rooms!.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 px-5 py-8 text-center lg:grid lg:min-h-[26rem] lg:content-center lg:justify-items-center lg:bg-white/[0.015]">
                    <LogoMark className="mb-4 hidden size-16 lg:block" />
                    <p className="font-medium lg:text-lg">Няма публични маси за {gameNames[game]} в момента.</p>
                    <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted">Създай маса и я направи публична, за да се появи тук, или покани приятели с кода ѝ.</p>
                    <button type="button" disabled={busy} onClick={onCreate}
                        className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full border border-gold-500/55 px-5 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-not-allowed disabled:opacity-50">
                        {createLabels[game]}
                    </button>
                </div>
                    : shown.length === 0 ? <p className="rounded-2xl border border-dashed border-white/15 px-5 py-6 text-center text-sm text-muted">
                        Нищо не отговаря на избора. <button type="button" onClick={() => { setQuery(""); setFilter("all"); setHideFull(false); }}
                            className="min-h-10 cursor-pointer text-soft underline decoration-line underline-offset-4 hover:text-gold-400">Покажи всички</button>
                    </p>
                        : <ul className={roomGrid}>
                            {shown.map(room => <li key={room.code} className="grid min-w-0 grid-cols-1">
                                <RoomCard room={room} game={game} actions={<>
                                    {room.joinable ? <button type="button" disabled={busy} onClick={() => onJoin(room.code)} className={roomActionPrimary}>{joinLabel(room)}</button>
                                        : !room.inGame && <span aria-disabled="true" className={roomActionPrimary}>Масата е пълна</span>}
                                    <button type="button" disabled={busy} onClick={() => onWatch(room.code)} className={roomActionSecondary}><WatchIcon />Наблюдавай</button>
                                </>} />
                            </li>)}
                        </ul>}
        </div>
    </section>;
}
