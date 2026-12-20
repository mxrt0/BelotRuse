import { useEffect, useState } from "react";
import SiteTopbar from "./ui/SiteTopbar";
import RoomCard, { roomActionPrimary, roomActionSecondary } from "./RoomCard";
import { SkeletonRows } from "./ui/Loading";
import { loadPublicTables, type PublicTables } from "../services/roomLookup";
import { listRefreshMs } from "../services/publicRooms";
import { tableHash } from "../services/invite";
import { createHash, createLabels, type GameSection } from "../services/siteNav";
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
        ? games.flatMap(game => tables[game].map(room => ({ game, room }))).filter(({ room }) => !openOnly || room.joinable)
        : [];

    return <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#173a2c_0%,#0b1413_60%)] pb-16 text-ink">
        <SiteTopbar active="tables" />
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-5 pt-7">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Маси</h1>
                    <p className="mt-1.5 max-w-md text-sm leading-6 text-soft">Публичните маси на трите игри. Частните се отварят с код или покана.</p>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-y border-white/[0.06] py-3">
                <div role="radiogroup" aria-label="Игра" className="flex flex-wrap gap-1.5">
                    {filters.map(item => <button key={item.id} type="button" role="radio" aria-checked={filter === item.id} onClick={() => setFilter(item.id)}
                        className="min-h-10 cursor-pointer rounded-full border border-white/12 px-4 text-sm font-medium text-soft transition hover:text-ink aria-checked:border-emerald-400/60 aria-checked:bg-emerald-500/20 aria-checked:text-emerald-100">
                        {item.label}
                    </button>)}
                </div>
                <label className="ml-auto flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-soft">
                    Само със свободни места
                    <input type="checkbox" checked={openOnly} onChange={event => setOpenOnly(event.target.checked)} className="peer sr-only" />
                    <span aria-hidden="true" className="relative h-6 w-10 rounded-full bg-white/15 transition peer-checked:bg-emerald-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-400 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4 motion-reduce:after:transition-none" />
                </label>
            </div>

            {tables === null ? <div className="mt-6"><SkeletonRows count={3} /></div>
                : tables === "failed" ? <p role="alert" className="mt-8 rounded-xl border border-red-400/25 bg-red-950/30 px-4 py-4 text-sm text-red-200">Списъкът не се зареди. Проверете връзката; опитваме отново след малко.</p>
                    : rows.length === 0 ? <div className="mt-8 rounded-2xl border border-dashed border-white/15 px-5 py-10 text-center">
                        <p className="font-semibold">Няма публични маси в момента</p>
                        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Създай своя и я направи публична от настройките на стаята, за да я виждат и други.</p>
                        <div className="mt-5 flex flex-wrap justify-center gap-2">
                            {games.map(game => <a key={game} href={createHash(game)} className={`${roomActionSecondary} flex-none`}>{createLabels[game]}</a>)}
                        </div>
                    </div>
                        : <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {rows.map(({ game, room }) => <li key={`${game}-${room.code}`}>
                                <RoomCard room={room} game={game} showGame={filter === "all"} actions={<>
                                    {room.joinable && <a href={signedInName ? tableHash(game, room.code, "join") : `#/${game}?room=${encodeURIComponent(room.code)}`} className={roomActionPrimary}>
                                        {room.inGame ? "Замени бот" : "Седни"}
                                    </a>}
                                    {room.inGame && <a href={tableHash(game, room.code, "watch")} className={roomActionSecondary}>
                                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" /><circle cx="10" cy="10" r="2.5" /></svg>
                                        Гледай
                                    </a>}
                                    {!room.joinable && !room.inGame && <span aria-disabled="true" className={roomActionPrimary}>Масата е пълна</span>}
                                </>} />
                            </li>)}
                        </ul>}
        </div>
    </main>;
}
