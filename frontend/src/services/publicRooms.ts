import type { TableRules } from "./ruleSets";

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
    return room.name ?? `Стаята на ${room.hostName}`;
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
