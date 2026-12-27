import type { NewTableRules, TableRules } from "./ruleSets";
import { t } from "./i18n.ts";

/** The create form's choices. Rooms start private; `rules` is Belote's. */
export interface NewRoom {
    isPublic: boolean;
    name: string;
    rules?: NewTableRules;
}

/** Someone at a public table (BelotRuse.Api.Rooms.PublicSeatView). Avatar and colour come only from Belote. */
export interface PublicSeat {
    name: string;
    isHost: boolean;
    isBot: boolean;
    photo?: string | null;
    avatar?: string;
    color?: string;
}

// A public room as the server lists it (BelotRuse.Api.Rooms.PublicRoomView).
export interface PublicRoom {
    code: string;
    name: string | null;
    hostName: string;
    humans: number;
    bots: number;
    maxPlayers: number;
    inGame: boolean;
    joinable: boolean;
    /** Belote only; null or absent means Ruse rules. */
    /** "custom" for tables with house rules. */
    ruleSet?: TableRules | null;
    /** People first, the host leading, then bots. Missing only while an older server is still running. */
    players?: PublicSeat[];
}

export const roomNameLimit = 30;
export const listRefreshMs = 5000;

export function roomTitle(room: Pick<PublicRoom, "name" | "hostName">): string {
    return room.name ?? t("Масата на {hostName}", { hostName: room.hostName });
}

/** Free places at the table right now; bots count as taken. */
export function freeSeats(room: Pick<PublicRoom, "humans" | "bots" | "maxPlayers">): number {
    return Math.max(0, room.maxPlayers - room.humans - room.bots);
}

/** Every place at the table in the order the card shows them; null is an open one. */
export function seatsOf(room: PublicRoom): (PublicSeat | null)[] {
    const players = room.players ?? [
        ...Array.from({ length: room.humans }, (_, index) => ({ name: index === 0 ? room.hostName : t("Играч"), isHost: index === 0, isBot: false })),
        ...Array.from({ length: room.bots }, () => ({ name: t("Бот"), isHost: false, isBot: true }))
    ];
    return [...players, ...Array.from({ length: freeSeats(room) }, () => null)];
}

/** What the join button does: takes a free place, or a bot's place when none is free. Null when nobody can join. */
export function joinLabel(room: Pick<PublicRoom, "humans" | "bots" | "maxPlayers" | "joinable" | "inGame">): string | null {
    if (!room.joinable) return null;
    return room.inGame || freeSeats(room) === 0 ? t("Замени бот") : t("Влез в масата");
}

/** The lobby's filter chips: everything, tables with a free seat, games in progress, or one Belote rule set. */
export type RoomFilter = "all" | "open" | "playing" | TableRules;

/** Rooms matching the search text (title, host or code) and the chosen chip, in the server's order. */
export function filterRooms(rooms: PublicRoom[], query: string, filter: RoomFilter): PublicRoom[] {
    const text = query.trim().toLocaleLowerCase("bg");
    return rooms.filter(room => {
        if (filter === "open" && !room.joinable) return false;
        if (filter === "playing" && !room.inGame) return false;
        if (filter !== "all" && filter !== "open" && filter !== "playing" && (room.ruleSet ?? "ruse") !== filter) return false;
        if (!text) return true;
        return [roomTitle(room), room.hostName, room.code, ...(room.players ?? []).filter(player => !player.isBot).map(player => player.name)].some(value => value.toLocaleLowerCase("bg").includes(text));
    });
}

export type RoomOrder = "newest" | "fullest";

/** "По запълненост" puts the tables closest to starting first and the ones nobody can join last; otherwise the server's order. */
export function sortRooms(rooms: PublicRoom[], order: RoomOrder): PublicRoom[] {
    if (order === "newest") return rooms;
    return [...rooms].sort((a, b) => Number(b.joinable) - Number(a.joinable) || freeSeats(a) - freeSeats(b));
}
