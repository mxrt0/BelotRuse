import type { ReactNode } from "react";
import { roomTitle, type PublicRoom } from "../services/publicRooms";
import { tableRulesNames } from "../services/ruleSets";
import type { GameSection } from "../services/siteNav";

const gameTags: Record<GameSection, { label: string; className: string }> = {
    belote: { label: "Белот", className: "bg-emerald-400/12 text-emerald-200" },
    poker: { label: "Покер", className: "bg-rose-400/12 text-rose-200" },
    santase: { label: "Сантасе", className: "bg-teal-400/12 text-teal-200" }
};

/** One seat in the row: a person, a bot, or an open place. */
function Seat({ kind }: { kind: "person" | "bot" | "open" }) {
    if (kind === "open") return <span className="grid size-9 place-items-center rounded-full border border-dashed border-emerald-300/45 text-emerald-200/80">
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 5v10M5 10h10" /></svg>
    </span>;
    return <span className={`grid size-9 place-items-center rounded-full border ${kind === "bot" ? "border-white/15 bg-white/[0.06] text-base" : "border-gold-500/40 bg-[radial-gradient(circle_at_50%_35%,#e5be7855,#1d3b33)] text-[#e9dcc0]"}`}>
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
    const seats: ("person" | "bot" | "open")[] = [
        ...Array<"person">(room.humans).fill("person"),
        ...Array<"bot">(room.bots).fill("bot"),
        ...Array<"open">(Math.max(0, room.maxPlayers - seated)).fill("open")
    ];
    const shown = seats.slice(0, 6);
    const tag = gameTags[game];

    return <article className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#111d19] shadow-[0_12px_32px_#0006]" aria-label={`${roomTitle(room)}, ${tag.label}`}>
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
            <div className="min-w-0">
                <h3 className="truncate font-semibold">{roomTitle(room)}</h3>
                <p className="mt-0.5 truncate text-xs text-muted">{room.name ? `Домакин: ${room.hostName}` : "Публична маса"}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${room.inGame ? "bg-gold-500/15 text-gold-400" : "bg-emerald-400/15 text-emerald-300"}`}>
                {room.inGame ? "В игра" : "Чака играчи"}
            </span>
        </header>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
            <ul aria-label={`${room.humans} ${room.humans === 1 ? "играч" : "играчи"}${room.bots ? `, ${room.bots} ${room.bots === 1 ? "бот" : "бота"}` : ""}`} className="flex flex-wrap gap-1.5">
                {shown.map((kind, index) => <li key={index} aria-hidden="true"><Seat kind={kind} /></li>)}
            </ul>
            <span className="shrink-0 rounded-xl border border-white/10 bg-black/20 px-2.5 py-1 text-center leading-tight">
                <span className="block text-base font-bold tabular-nums">{seated} / {room.maxPlayers}</span>
                <span className="block text-[10px] text-muted">места</span>
            </span>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-3 text-[11px] font-medium">
            {showGame && <span className={`rounded-full px-2 py-0.5 ${tag.className}`}>{tag.label}</span>}
            {game === "belote" && <span className="rounded-full border border-white/10 px-2 py-0.5 text-soft">{tableRulesNames[room.ruleSet ?? "ruse"]}</span>}
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-soft">Публична</span>
            {room.inGame && <span className="rounded-full border border-white/10 px-2 py-0.5 text-soft">Може да се гледа</span>}
        </div>
        <div className="mt-auto flex gap-2 px-4 pb-4">{actions}</div>
    </article>;
}

export const roomActionPrimary = "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-[0_6px_18px_#05966940] transition hover:bg-emerald-500 aria-disabled:cursor-not-allowed aria-disabled:bg-white/10 aria-disabled:text-muted aria-disabled:shadow-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";
export const roomActionSecondary = "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-gold-500/55 px-4 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";
