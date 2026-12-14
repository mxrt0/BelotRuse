import { joinBlocker, roomTitle, seatsLabel, type PublicRoom } from "../services/publicRooms";
import { ClassicChip } from "./RuleSetPicker";

// The live list of public rooms on a game's entry screen. Private rooms never appear here.
export default function PublicRooms({ rooms, hasName, busy, onJoin, onWatch }: {
    rooms: PublicRoom[] | null;
    hasName: boolean;
    busy: boolean;
    onJoin: (code: string) => void;
    /** Games in progress can be watched without a name or a seat. */
    onWatch?: (code: string) => void;
}) {
    return (
        <section aria-labelledby="public-rooms-heading" className="text-left">
            <h2 id="public-rooms-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
                Публични стаи
                {rooms && rooms.length > 0 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs tabular-nums text-slate-300">{rooms.length}</span>}
            </h2>
            {rooms === null ? <p className="rounded-xl border border-white/10 px-4 py-5 text-center text-sm text-slate-400">Зареждане…</p>
                : rooms.length === 0 ? <p className="rounded-xl border border-dashed border-white/15 px-4 py-5 text-center text-sm text-slate-400">Няма публични стаи. Създайте първата!</p>
                    : <ul className="grid max-h-80 gap-2 overflow-y-auto pr-0.5">
                        {rooms.map(room => {
                            const blocker = joinBlocker(room, hasName);
                            const title = roomTitle(room);
                            return (
                                <li key={room.code} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold text-slate-100">{title}</p>
                                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                                            {room.name && <span className="max-w-[10rem] truncate">{room.hostName}</span>}
                                            <span className="tabular-nums">{seatsLabel(room)}</span>
                                            <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${room.inGame ? "bg-[#e5be78]/15 text-[#f5d99c]" : "bg-emerald-400/15 text-emerald-300"}`}>
                                                {room.inGame ? "В игра" : "В лоби"}
                                            </span>
                                            {room.ruleSet === "classic" && <ClassicChip />}
                                        </p>
                                    </div>
                                    {room.inGame && onWatch && <button type="button" disabled={busy} aria-label={`Гледай ${title}`}
                                        onClick={() => onWatch(room.code)}
                                        className="min-h-10 shrink-0 cursor-pointer rounded-lg border border-white/15 px-3 text-sm font-semibold text-slate-200 transition hover:border-[#e5be78]/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
                                        Гледай
                                    </button>}
                                    {(!room.inGame || !onWatch || room.joinable) && <button type="button" disabled={busy || blocker !== null} title={blocker ?? undefined}
                                        aria-label={blocker ? `${title}: ${blocker}` : `Влез в ${title}`}
                                        onClick={() => onJoin(room.code)}
                                        className="min-h-10 shrink-0 cursor-pointer rounded-lg bg-[#e5be78] px-4 text-sm font-bold text-[#17241d] transition hover:bg-[#f5d99c] disabled:cursor-not-allowed disabled:opacity-40">
                                        Влез
                                    </button>}
                                </li>
                            );
                        })}
                    </ul>}
            {rooms && rooms.some(room => room.joinable) && !hasName && <p className="mt-2 text-center text-xs text-slate-400">Въведете име, за да влезете.</p>}
        </section>
    );
}
