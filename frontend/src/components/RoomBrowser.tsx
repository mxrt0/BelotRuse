import { useState } from "react";
import { filterRooms, type PublicRoom, type RoomFilter } from "../services/publicRooms";
import { tableRuleChoices, tableRulesNames } from "../services/ruleSets";
import { createLabels, type GameSection } from "../services/siteNav";
import RoomCard, { roomActionPrimary, roomActionSecondary } from "./RoomCard";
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
            <h2 id="room-browser-title" className="text-lg font-semibold">Публични маси</h2>
            {rooms && rooms.length > 0 && <span className="text-sm tabular-nums text-muted">{rooms.length}</span>}
        </div>

        {rooms && rooms.length > 0 && <div className="mt-3 grid gap-2.5">
            <label className="relative block">
                <span className="sr-only">Търси маса</span>
                <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3 3" /></svg>
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Търси по име или код"
                    className="min-h-11 w-full rounded-xl border border-white/10 bg-black/25 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-gold-500/60" />
            </label>
            <div role="radiogroup" aria-label="Покажи" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                {filters.map(item => <button key={item.id} type="button" role="radio" aria-checked={filter === item.id} onClick={() => setFilter(item.id)}
                    className="min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-white/12 px-3.5 text-sm font-medium text-soft transition hover:text-ink aria-checked:border-emerald-400/60 aria-checked:bg-emerald-500/20 aria-checked:text-emerald-100">
                    {item.label}
                </button>)}
            </div>
        </div>}

        <div className="mt-3" aria-live="polite">
            {shown === null ? <SkeletonRows count={2} className="h-40" />
                : rooms!.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 px-5 py-8 text-center">
                    <p className="font-medium">Няма публични маси за {gameNames[game]} в момента.</p>
                    <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted">Създай маса и я направи публична, за да се появи тук, или покани приятели с кода ѝ.</p>
                    <button type="button" disabled={busy} onClick={onCreate}
                        className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full border border-gold-500/55 px-5 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-not-allowed disabled:opacity-50">
                        {createLabels[game]}
                    </button>
                </div>
                    : shown.length === 0 ? <p className="rounded-2xl border border-dashed border-white/15 px-5 py-6 text-center text-sm text-muted">
                        Нищо не отговаря на избора. <button type="button" onClick={() => { setQuery(""); setFilter("all"); }}
                            className="min-h-10 cursor-pointer text-soft underline decoration-line underline-offset-4 hover:text-gold-400">Покажи всички</button>
                    </p>
                        : <ul className="grid gap-3 sm:grid-cols-2">
                            {shown.map(room => <li key={room.code} className="grid">
                                <RoomCard room={room} game={game} actions={<>
                                    {room.joinable && <button type="button" disabled={busy} onClick={() => onJoin(room.code)} className={roomActionPrimary}>
                                        {room.inGame ? "Замени бот" : "Седни"}
                                    </button>}
                                    {room.inGame && <button type="button" disabled={busy} onClick={() => onWatch(room.code)} className={roomActionSecondary}>
                                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" /><circle cx="10" cy="10" r="2.5" /></svg>
                                        Гледай
                                    </button>}
                                    {!room.joinable && !room.inGame && <span aria-disabled="true" className={roomActionPrimary}>Масата е пълна</span>}
                                </>} />
                            </li>)}
                        </ul>}
        </div>
    </section>;
}
