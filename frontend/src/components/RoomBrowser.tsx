import { useState } from "react";
import { filterRooms, joinLabel, type PublicRoom, type RoomFilter } from "../services/publicRooms";
import { tableRuleChoices, tableRulesNames } from "../services/ruleSets";
import { createLabels, type GameSection } from "../services/siteNav";
import RoomCard, { filterChip, filterTrack, inviteTile, roomActionPrimary, roomActionSecondary, roomGrid, WatchIcon } from "./RoomCard";
import { LogoMark } from "./ui/Brand";
import { goldOutlineButton } from "./ui/styles";
import { SkeletonRows } from "./ui/Loading";

const baseFilters: { id: RoomFilter; label: string }[] = [
    { id: "all", label: "Всички" },
    { id: "open", label: "Свободни места" },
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
    const [filter, setFilter] = useState<RoomFilter>("all");
    const filters = game === "belote"
        ? [...baseFilters, ...tableRuleChoices.map(id => ({ id, label: tableRulesNames[id] }))]
        : baseFilters;
    const shown = rooms ? filterRooms(rooms, query, filter) : null;

    return <section aria-labelledby="room-browser-title" className="min-w-0">
        <div className="flex items-baseline gap-2">
            <h2 id="room-browser-title" className="text-lg font-semibold lg:text-xl">Публични маси</h2>
            {rooms && rooms.length > 0 && <span className="text-sm tabular-nums text-muted">{rooms.length}</span>}
        </div>

        {rooms && rooms.length > 0 && <div className="mt-3 grid gap-2.5 xl:flex xl:items-center xl:gap-3">
            <label className="relative block xl:min-w-0 xl:flex-1">
                <span className="sr-only">Търси маса</span>
                <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3 3" /></svg>
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Име или код"
                    className="min-h-11 w-full rounded-xl border border-white/10 bg-black/25 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-gold-500/60" />
            </label>
            <div role="radiogroup" aria-label="Покажи" className={`-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:mx-0 lg:w-fit ${filterTrack}`}>
                {filters.map(item => <button key={item.id} type="button" role="radio" aria-checked={filter === item.id} onClick={() => setFilter(item.id)}
                    className={filterChip}>
                    {item.label}
                </button>)}
            </div>
        </div>}

        <div className="mt-3" aria-live="polite">
            {shown === null ? <SkeletonRows count={2} className="h-40" />
                : rooms!.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 px-5 py-8 text-center lg:grid lg:min-h-[26rem] lg:content-center lg:justify-items-center lg:bg-white/[0.015]">
                    <LogoMark className="mb-4 hidden size-16 lg:block" />
                    <p className="font-medium lg:text-lg">Няма публични маси за {gameNames[game]} в момента.</p>
                    <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted">Създай маса и я направи публична, за да се появи тук, или покани приятели с кода ѝ.</p>
                    <button type="button" disabled={busy} onClick={onCreate}
                        className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-gold-500/55 px-5 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-not-allowed disabled:opacity-50">
                        {createLabels[game]}
                    </button>
                </div>
                    : shown.length === 0 ? <p className="rounded-2xl border border-dashed border-white/15 px-5 py-6 text-center text-sm text-muted">
                        Нищо не отговаря на избора. <button type="button" onClick={() => { setQuery(""); setFilter("all"); }}
                            className="min-h-10 cursor-pointer text-soft underline decoration-line underline-offset-4 hover:text-gold-400">Покажи всички</button>
                    </p>
                        : <ul className={roomGrid}>
                            {shown.map(room => <li key={room.code} className="grid">
                                <RoomCard room={room} game={game} actions={<>
                                    {room.joinable ? <button type="button" disabled={busy} onClick={() => onJoin(room.code)} className={roomActionPrimary}>{joinLabel(room)}</button>
                                        : !room.inGame && <span aria-disabled="true" className={roomActionPrimary}>Масата е пълна</span>}
                                    <button type="button" disabled={busy} onClick={() => onWatch(room.code)} className={roomActionSecondary}><WatchIcon />Наблюдавай</button>
                                </>} />
                            </li>)}
                            {shown.length < 6 && <li className={inviteTile}>
                                <p className="font-medium">Не виждаш своята маса?</p>
                                <p className="max-w-56 text-sm leading-6 text-muted">Създай нова и покани приятели с кода ѝ.</p>
                                <button type="button" disabled={busy} onClick={onCreate} className={goldOutlineButton}>{createLabels[game]}</button>
                            </li>}
                        </ul>}
        </div>
    </section>;
}
