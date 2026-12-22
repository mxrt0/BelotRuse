import type { NewTableRules, TableRules } from "./ruleSets";

/** The create form's choices. Rooms start private; `rules` is Belote's. */
export interface NewRoom {
    isPublic: boolean;
    name: string;
    rules?: NewTableRules;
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
}

export const roomNameLimit = 30;
export const listRefreshMs = 5000;

export function roomTitle(room: Pick<PublicRoom, "name" | "hostName">): string {
    return room.name ?? `Масата на ${room.hostName}`;
}

// "2/4 · 1 бот": everyone seated out of the table size, with the bots called out.
export function seatsLabel(room: Pick<PublicRoom, "humans" | "bots" | "maxPlayers">): string {
    const seated = `${room.humans + room.bots}/${room.maxPlayers}`;
    return room.bots ? `${seated} · ${room.bots} ${room.bots === 1 ? "бот" : "бота"}` : seated;
}

// Why the join button is off, or null when it can be pressed.
export function joinBlocker(room: Pick<PublicRoom, "joinable" | "inGame">, hasName: boolean): string | null {
    if (!room.joinable) return room.inGame ? "Играта тече" : "Стаята е пълна";
    if (!hasName) return "Въведете име, за да влезете";
    return null;
}

/** Free places at the table right now; bots count as taken. */
export function freeSeats(room: Pick<PublicRoom, "humans" | "bots" | "maxPlayers">): number {
    return Math.max(0, room.maxPlayers - room.humans - room.bots);
}

/** What the join button does: takes a free place, or a bot's place when none is free. Null when nobody can join. */
export function joinLabel(room: Pick<PublicRoom, "humans" | "bots" | "maxPlayers" | "joinable" | "inGame">): string | null {
    if (!room.joinable) return null;
    return room.inGame || freeSeats(room) === 0 ? "Замени бот" : "Влез в масата";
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
        return [roomTitle(room), room.hostName, room.code].some(value => value.toLocaleLowerCase("bg").includes(text));
    });
}
