import { joinBlocker, roomTitle, seatsLabel, type PublicRoom } from "../services/publicRooms";
import { labels } from "../services/uiText";
import { RuleSetChip } from "./RuleSetPicker";
import { SkeletonRows } from "./ui/Loading";

// The live list of public rooms on a game's entry screen. Private rooms never appear here.
// It starts collapsed: the count in the summary is enough until someone wants to browse.
export default function PublicRooms({ rooms, hasName, busy, onJoin, onWatch }: {
    rooms: PublicRoom[] | null;
    hasName: boolean;
    busy: boolean;
    onJoin: (code: string) => void;
    /** Games in progress can be watched without a name or a seat. */
    onWatch?: (code: string) => void;
}) {
    return (
        <details className="group text-left">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-sm font-semibold text-soft transition hover:text-ink [&::-webkit-details-marker]:hidden">
                Публични стаи
                {rooms && rooms.length > 0 && <span className="rounded-full bg-gold-500/15 px-2 py-0.5 text-xs tabular-nums text-gold-400">{rooms.length}</span>}
                <svg viewBox="0 0 20 20" aria-hidden="true" className="ml-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg>
            </summary>
            <div className="pb-1 pt-2">
                {rooms === null ? <SkeletonRows count={2} />
                    : rooms.length === 0 ? <p className="rounded-xl border border-dashed border-white/15 px-4 py-4 text-center text-sm text-muted">Няма публични стаи в момента.</p>
                        : <ul className="grid max-h-80 gap-2 overflow-y-auto pr-0.5">
                            {rooms.map(room => {
                                const blocker = joinBlocker(room, hasName);
                                const title = roomTitle(room);
                                return (
                                    <li key={room.code} className="flex min-h-14 items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-ink">{title}</p>
                                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                                {room.name && <span className="max-w-[10rem] truncate">{room.hostName}</span>}
                                                <span className="tabular-nums">{seatsLabel(room)}</span>
                                                <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${room.inGame ? "bg-gold-500/15 text-gold-400" : "bg-emerald-400/15 text-emerald-300"}`}>
                                                    {room.inGame ? "В игра" : "В лоби"}
                                                </span>
                                                {room.ruleSet && <RuleSetChip rules={room.ruleSet} />}
                                            </p>
                                        </div>
                                        {room.inGame && onWatch && <button type="button" disabled={busy} aria-label={`${labels.watch} ${title}`}
                                            onClick={() => onWatch(room.code)}
                                            className="min-h-10 shrink-0 cursor-pointer rounded-lg border border-white/15 px-3 text-sm font-semibold text-soft transition hover:border-gold-500/60 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40">
                                            {labels.watch}
                                        </button>}
                                        {(!room.inGame || !onWatch || room.joinable) && <button type="button" disabled={busy || blocker !== null} title={blocker ?? undefined}
                                            aria-label={blocker ? `${title}: ${blocker}` : `${labels.join} в ${title}`}
                                            onClick={() => onJoin(room.code)}
                                            className="min-h-10 shrink-0 cursor-pointer rounded-lg bg-gold-500 px-4 text-sm font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40">
                                            {labels.join}
                                        </button>}
                                    </li>
                                );
                            })}
                        </ul>}
                {rooms && rooms.some(room => room.joinable) && !hasName && <p className="mt-2 text-center text-xs text-muted">{labels.needName}</p>}
            </div>
        </details>
    );
}
