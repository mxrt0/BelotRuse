import { useEffect, useState } from "react";
import SiteTopbar from "./ui/SiteTopbar";
import RoomCard, { filterChip, filterTrack, inviteTile, roomActionPrimary, roomActionSecondary, roomGrid, WatchIcon } from "./RoomCard";
import { SkeletonRows } from "./ui/Loading";
import { loadPublicTables, type PublicTables } from "../services/roomLookup";
import { filterRooms, joinLabel, listRefreshMs } from "../services/publicRooms";
import { tableHash } from "../services/invite";
import { createHash, createLabels, gameNames, type GameSection } from "../services/siteNav";
import { useAccount } from "../services/account";

type Filter = "all" | GameSection;
const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Всички" }, { id: "belote", label: "Белот" }, { id: "poker", label: "Покер" }, { id: "santase", label: "Сантасе" }
];

/** "Маси": every game's public tables in one list, refreshed every few seconds while the tab is visible. */
export default function TablesPage() {
    const account = useAccount();
    const [tables, setTables] = useState<PublicTables | null | "failed">(null);
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");
    const [openOnly, setOpenOnly] = useState(false);

    useEffect(() => {
        let current = true;
        let timer: number | undefined;
        async function refresh() {
            window.clearTimeout(timer);
            if (!document.hidden) {
                const loaded = await loadPublicTables();
                if (current) setTables(previous => loaded ?? (previous && previous !== "failed" ? previous : "failed"));
            }
            if (current) timer = window.setTimeout(() => void refresh(), listRefreshMs);
        }
        const onVisible = () => { if (!document.hidden) void refresh(); };
        void refresh();
        document.addEventListener("visibilitychange", onVisible);
        return () => { current = false; window.clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
    }, []);

    const signedInName = account.status === "signedIn" && !!account.displayName;
    const games: GameSection[] = filter === "all" ? ["belote", "poker", "santase"] : [filter];
    const rows = tables && tables !== "failed"
        ? games.flatMap(game => filterRooms(tables[game], query, openOnly ? "open" : "all").map(room => ({ game, room })))
        : [];

    const listed = !!tables && tables !== "failed" && games.some(game => tables[game].length > 0);

    return <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#173a2c_0%,#0b1413_60%)] pb-16 text-ink">
        <SiteTopbar active="tables" />
        <div className="mx-auto max-w-6xl px-4 sm:px-8 lg:max-w-page">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-5 pt-7">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Маси</h1>
                    <p className="mt-1.5 max-w-md text-sm lg:max-w-none leading-6 text-soft">Публичните маси на трите игри. Частните се отварят с код или покана.</p>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-y border-white/[0.06] py-3">
                <label className="relative hidden w-80 lg:block">
                    <span className="sr-only">Търси маса</span>
                    <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3 3" /></svg>
                    <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Търси по име или код"
                        className="min-h-11 w-full rounded-xl border border-white/10 bg-black/25 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-gold-500/60" />
                </label>
                <div role="radiogroup" aria-label="Игра" className={`flex flex-wrap gap-1.5 ${filterTrack}`}>
                    {filters.map(item => <button key={item.id} type="button" role="radio" aria-checked={filter === item.id} onClick={() => setFilter(item.id)}
                        className={filterChip}>
                        {item.label}
                    </button>)}
                </div>
                <label className="ml-auto flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-soft lg:ml-0 lg:min-h-11 lg:rounded-xl lg:border lg:border-white/10 lg:bg-black/25 lg:px-3.5">
                    Само със свободни места
                    <input type="checkbox" checked={openOnly} onChange={event => setOpenOnly(event.target.checked)} className="peer sr-only" />
                    <span aria-hidden="true" className="relative h-6 w-10 rounded-full bg-white/15 transition peer-checked:bg-emerald-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-400 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4 motion-reduce:after:transition-none" />
                </label>
            </div>

            {tables === null ? <div className="mt-6"><SkeletonRows count={3} /></div>
                : tables === "failed" ? <p role="alert" className="mt-8 rounded-xl border border-red-400/25 bg-red-950/30 px-4 py-4 text-sm text-red-200">Списъкът не се зареди. Проверете връзката; опитваме отново след малко.</p>
                    : rows.length === 0 ? <div className="mt-8 rounded-2xl border border-dashed border-white/15 px-5 py-10 text-center lg:grid lg:min-h-96 lg:content-center lg:bg-white/[0.015]">
                        <p className="font-semibold lg:text-lg">{listed ? "Нищо не отговаря на избора" : "Няма публични маси в момента"}</p>
                        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{listed ? "Промени търсенето или създай своя маса." : "Създай своя и я направи публична от настройките на стаята, за да я виждат и други."}</p>
                        <div className="mt-5 flex flex-wrap justify-center gap-2">
                            {games.map(game => <a key={game} href={createHash(game)} className={`${roomActionSecondary} flex-none`}>{createLabels[game]}</a>)}
                        </div>
                    </div>
                        : <ul className={`mt-6 ${roomGrid}`}>
                            {rows.map(({ game, room }) => <li key={`${game}-${room.code}`}>
                                <RoomCard room={room} game={game} showGame={filter === "all"} actions={<>
                                    {room.joinable ? <a href={signedInName ? tableHash(game, room.code, "join") : `#/${game}?room=${encodeURIComponent(room.code)}`} className={roomActionPrimary}>{joinLabel(room)}</a>
                                        : !room.inGame && <span aria-disabled="true" className={roomActionPrimary}>Масата е пълна</span>}
                                    <a href={tableHash(game, room.code, "watch")} className={roomActionSecondary}><WatchIcon />Наблюдавай</a>
                                </>} />
                            </li>)}
                            {rows.length < 8 && <li className={inviteTile}>
                                <p className="font-medium">Създай своя маса</p>
                                <p className="max-w-60 text-sm leading-6 text-muted">Избери игра и покани приятели с кода.</p>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {games.map(game => <a key={game} href={createHash(game)} aria-label={createLabels[game]} className="inline-flex min-h-10 items-center rounded-lg border border-gold-500/50 px-3.5 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:outline-gold-400">{gameNames[game]}</a>)}
                                </div>
                            </li>}
                        </ul>}
        </div>
    </main>;
}
