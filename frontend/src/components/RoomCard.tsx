import type { ReactNode } from "react";
import { freeSeats, roomTitle, type PublicRoom } from "../services/publicRooms";
import { tableRulesNames } from "../services/ruleSets";
import type { GameSection } from "../services/siteNav";

const gameTags: Record<GameSection, { label: string; className: string }> = {
    belote: { label: "Белот", className: "bg-emerald-400/12 text-emerald-200" },
    poker: { label: "Покер", className: "bg-rose-400/12 text-rose-200" },
    santase: { label: "Сантасе", className: "bg-teal-400/12 text-teal-200" }
};

type SeatKind = "person" | "bot" | "open";
const seatNames: Record<SeatKind, string> = { person: "Играч", bot: "Бот", open: "Свободно място" };

/** One seat in the row: a person, a bot, or an open place. */
function Seat({ kind, small }: { kind: SeatKind; small: boolean }) {
    const size = small ? "size-9 lg:size-7" : "size-9 lg:size-10";
    if (kind === "open") return <span className={`grid ${size} place-items-center rounded-full border border-dashed border-emerald-300/45 text-emerald-200/80`}>
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 5v10M5 10h10" /></svg>
    </span>;
    return <span className={`grid ${size} place-items-center rounded-full border ${kind === "bot" ? "border-white/15 bg-white/[0.06] text-base" : "border-gold-500/40 bg-[radial-gradient(circle_at_50%_35%,#e5be7855,#1d3b33)] text-[#e9dcc0]"}`}>
        {kind === "bot" ? "🤖" : <svg viewBox="0 0 48 48" className="size-6" fill="currentColor"><circle cx="24" cy="17" r="8" /><path d="M9 44a15 15 0 0 1 30 0Z" /></svg>}
    </span>;
}

/**
 * A public table as a card: its name, who sits there (people, bots, open seats), its rules and state, and actions.
 * Everything shown comes from the server's listing (PublicRoomView); nothing is guessed.
 */
export default function RoomCard({ room, game, showGame = false, actions }: {
    room: PublicRoom;
    game: GameSection;
    showGame?: boolean;
    actions: ReactNode;
}) {
    const seated = room.humans + room.bots;
    const open = freeSeats(room);
    const seats: SeatKind[] = [
        ...Array<"person">(room.humans).fill("person"),
        ...Array<"bot">(room.bots).fill("bot"),
        ...Array<"open">(open).fill("open")
    ];
    const shown = seats.slice(0, 6);
    const tag = gameTags[game];
    // Names fit under the seats of the two- and four-player tables; poker's six stay compact.
    const small = room.maxPlayers > 4;
    const status = room.inGame ? "В игра" : !room.joinable ? "Пълна" : open === 0 ? "Място на бот" : "Чака играчи";
    const badge = "rounded-md px-2 py-0.5";

    return <article className="flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#111d19] shadow-[0_12px_32px_#0006] transition-colors focus-within:border-emerald-400/35 hover:border-emerald-400/35" aria-label={`${roomTitle(room)}, ${tag.label}`}>
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
            <div className="min-w-0">
                <h3 className="truncate font-semibold">{roomTitle(room)}</h3>
                <p className="mt-0.5 truncate text-xs text-muted">Домакин: {room.hostName}</p>
            </div>
            <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${room.inGame ? "bg-gold-500/15 text-gold-400" : room.joinable ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-soft"}`}>
                {status}
            </span>
        </header>
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:gap-2">
            <ul aria-label={`${room.humans} ${room.humans === 1 ? "играч" : "играчи"}${room.bots ? `, ${room.bots} ${room.bots === 1 ? "бот" : "бота"}` : ""}, ${open === 1 ? "1 свободно място" : `${open} свободни места`}`} className={`flex flex-wrap gap-1.5 ${small ? "" : "lg:grid lg:w-[13rem] lg:grid-cols-4 lg:gap-0"}`}>
                {shown.map((kind, index) => <li key={index} aria-hidden="true" title={index === 0 ? `Домакин: ${room.hostName}` : seatNames[kind]} className="flex min-w-0 flex-col items-center gap-1">
                    <Seat kind={kind} small={small} />
                    {!small && <span className={`hidden w-full truncate px-px text-center lg:block ${kind === "open" ? "text-[10px] text-emerald-300" : "text-[11px] text-soft"}`}>
                        {index === 0 ? room.hostName : kind === "open" ? "Свободно" : seatNames[kind]}
                    </span>}
                </li>)}
            </ul>
            <span className="shrink-0 rounded-xl border border-white/10 bg-black/20 px-2.5 py-1 lg:px-1.5 text-center leading-tight">
                <span className="block text-base font-bold tabular-nums">{seated} / {room.maxPlayers}</span>
                <span className="block text-[10px] text-muted">места</span>
            </span>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-3 text-[11px] font-medium">
            {open > 0 && <span className={`${badge} bg-emerald-400/12 text-emerald-300`}>{open === 1 ? "1 свободно място" : `${open} свободни места`}</span>}
            {showGame && <span className={`${badge} ${tag.className}`}>{tag.label}</span>}
            {game === "belote" && <span className={`${badge} border border-white/10 text-soft`}>{tableRulesNames[room.ruleSet ?? "ruse"]}</span>}
            <span className={`${badge} border border-white/10 text-soft`}>Публична</span>
        </div>
        <div className="mt-auto flex flex-wrap gap-2 px-4 pb-4">{actions}</div>
    </article>;
}

export const roomActionPrimary = "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl bg-emerald-600 px-3 lg:min-h-11 text-sm font-bold text-white shadow-[0_6px_18px_#05966940] transition hover:bg-emerald-500 aria-disabled:cursor-not-allowed aria-disabled:bg-white/10 aria-disabled:text-muted aria-disabled:shadow-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";
export const roomActionSecondary = "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-gold-500/55 px-3 lg:min-h-11 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";

/** The eye on every "Наблюдавай". */
export function WatchIcon() {
    return <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" /><circle cx="10" cy="10" r="2.5" /></svg>;
}

/** Filter chips that read as one control on desktop: a filled choice inside a single track. Phones keep separate chips. */
export const filterTrack = "lg:gap-1 lg:rounded-xl lg:border lg:border-white/10 lg:bg-black/25 lg:p-1";
export const filterChip = "min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-white/12 px-3.5 text-sm font-medium text-soft transition hover:text-ink aria-checked:border-emerald-400/60 aria-checked:bg-emerald-500/20 aria-checked:text-emerald-100 lg:min-h-9 lg:rounded-lg lg:border-transparent lg:hover:bg-white/[0.06] lg:aria-checked:border-transparent lg:aria-checked:bg-emerald-600 lg:aria-checked:text-white";
/** Room cards fill the width: as many equal columns as fit. */
export const roomGrid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] lg:gap-4";
/** A dashed tile that closes a short list, so a quiet lobby still offers something to do. */
export const inviteTile = "hidden min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/15 bg-white/[0.015] p-5 text-center lg:flex";
