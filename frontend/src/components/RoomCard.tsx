import type { ReactNode } from "react";
import PlayerAvatar from "./PlayerAvatar";
import { freeSeats, roomTitle, seatsOf, type PublicRoom, type PublicSeat } from "../services/publicRooms";
import { tableRulesNames } from "../services/ruleSets";
import type { GameSection } from "../services/siteNav";
import { t } from "../services/i18n";

const gameTags: Record<GameSection, { label: string; className: string }> = {
    belote: { label: t("Белот"), className: "bg-emerald-400/12 text-emerald-200" },
    poker: { label: t("Покер"), className: "bg-rose-400/12 text-rose-200" },
    santase: { label: t("Сантасе"), className: "bg-teal-400/12 text-teal-200" }
};

/** One place in the row: a person's picture, a bot, or an open place. */
function Seat({ player, small }: { player: PublicSeat | null; small: boolean }) {
    const size = small ? "size-9 lg:size-7" : "size-9 lg:size-10";
    if (!player) return <span className={`grid ${size} place-items-center rounded-full border border-dashed border-emerald-300/45 text-emerald-200/80`}>
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 5v10M5 10h10" /></svg>
    </span>;
    return <span className={`block ${size}`}>
        {player.isBot
            ? <span className="grid size-full place-items-center rounded-full border border-white/15 bg-white/[0.06] text-base">🤖</span>
            : <PlayerAvatar photo={player.photo} avatar={player.avatar} color={player.color} className={`rounded-full ${player.isHost ? "!border-gold-500/70" : ""}`} />}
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
    const shown = seatsOf(room).slice(0, 6);
    const people = (room.players ?? []).filter(player => !player.isBot).map(player => player.name).join(", ");
    const tag = gameTags[game];
    // Names fit under the seats of the two- and four-player tables; poker's six stay compact.
    const small = room.maxPlayers > 4;
    const status = room.inGame ? t("В игра") : !room.joinable ? t("Пълна") : open === 0 ? t("Място на бот") : t("Чака играчи");
    const badge = "rounded-full px-2.5 py-0.5";

    return <article className="flex h-full flex-col rounded-2xl border border-white/[0.08] bg-felt-900 shadow-[0_12px_32px_#0006] transition-colors focus-within:border-emerald-400/35 hover:border-emerald-400/35" aria-label={`${roomTitle(room)}, ${tag.label}`}>
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
            <div className="min-w-0">
                <h3 className="truncate font-semibold">{roomTitle(room)}</h3>
                <p className="mt-0.5 truncate text-xs text-muted">{t("Домакин: {hostName}", { hostName: room.hostName })}</p>
            </div>
            <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${room.inGame ? "border-gold-500/35 bg-gold-500/10 text-gold-400" : room.joinable ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-300" : "border-white/12 bg-white/[0.06] text-soft"}`}>
                {status}
            </span>
        </header>
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:gap-2">
            <ul aria-label={`${room.humans} ${room.humans === 1 ? t("играч") : t("играчи")}${people ? ` (${people})` : ""}${room.bots ? `, ${room.bots} ${room.bots === 1 ? t("бот") : t("бота")}` : ""}, ${open === 1 ? t("1 свободно място") : t("{open} свободни места", { open })}`} className={`flex min-w-0 flex-wrap gap-1.5 ${small ? "" : "lg:grid lg:w-[13rem] lg:grid-cols-4 lg:gap-0"}`}>
                {shown.map((player, index) => <li key={index} aria-hidden="true" title={!player ? t("Свободно място") : player.isHost ? t("Домакин: {name}", { name: player.name }) : player.name}
                    className={`flex min-w-0 flex-col items-center gap-1 ${small ? "" : "w-12 lg:w-auto"}`}>
                    <Seat player={player} small={small} />
                    {!small && <span className={`w-full truncate px-px text-center ${player ? "text-[11px] text-soft" : "text-[10px] text-emerald-300"}`}>
                        {!player ? t("Място") : player.isBot ? t("Бот") : player.name}
                    </span>}
                </li>)}
            </ul>
            <span className="shrink-0 rounded-xl border border-white/10 bg-black/20 px-2.5 py-1 lg:px-1.5 text-center leading-tight">
                <span className="block text-base font-bold tabular-nums">{seated} / {room.maxPlayers}</span>
                <span className="block text-[10px] text-muted">{t("места")}</span>
            </span>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-3 text-[11px] font-medium">
            {open > 0 && <span className={`${badge} bg-emerald-400/12 text-emerald-300`}>{open === 1 ? t("1 свободно място") : t("{open} свободни места", { open })}</span>}
            {showGame && <span className={`${badge} ${tag.className}`}>{tag.label}</span>}
            {game === "belote" && <span className={`${badge} border border-white/10 text-soft`}>{tableRulesNames[room.ruleSet ?? "ruse"]}</span>}
        </div>
        <div className="mt-auto flex flex-wrap gap-2 px-4 pb-4">{actions}</div>
    </article>;
}

export const roomActionPrimary = "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-emerald-300/25 bg-gradient-to-b from-[#1f9a64] to-[#14774b] px-3 lg:min-h-11 text-sm font-semibold text-white shadow-[0_6px_18px_#05966940] transition hover:brightness-115 aria-disabled:cursor-not-allowed aria-disabled:border-white/10 aria-disabled:bg-none aria-disabled:bg-white/10 aria-disabled:text-muted aria-disabled:shadow-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";
export const roomActionSecondary = "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-gold-500/55 bg-gold-500/[0.07] px-3 lg:min-h-11 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";

/** The eye on every "Наблюдавай". */
export function WatchIcon() {
    return <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" /><circle cx="10" cy="10" r="2.5" /></svg>;
}

/** Filter chips: separate pills, the chosen one filled. */
export const filterChip = "min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-white/12 bg-white/[0.03] px-4 text-sm font-medium text-soft transition hover:border-white/25 hover:text-ink focus-visible:outline-2 focus-visible:outline-gold-400 aria-checked:border-emerald-400/50 aria-checked:bg-[#177a4e] aria-checked:text-white";
/** Room cards fill the width: as many equal columns as fit. */
export const roomGrid = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] lg:gap-4";
/** A dashed tile that closes a short list, so a quiet lobby still offers something to do. */
export const inviteTile = "hidden min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/15 bg-white/[0.015] p-5 text-center lg:flex";
