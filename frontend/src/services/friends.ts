// Pure helpers for the friends page and invites. Mirrors Accounts/Friends.cs and Social/Presence.cs.
import { tableGameNames } from "./invite.ts";
import type { TableGame } from "./invite.ts";
import { t } from "./i18n.ts";

export interface FriendPerson {
    id: string; name: string; avatar: string | null; color: string | null; photo: string | null; rating: number | null;
    /** The address of their page. */
    playerId?: string | null;
}
export interface FriendsData {
    code: string; friends: FriendPerson[]; incoming: FriendPerson[]; outgoing: FriendPerson[]; suggestions: FriendPerson[];
}
export type PresenceState = "offline" | "online" | "playing";
export interface FriendPresence { id: string; state: PresenceState; game: TableGame | null; roomCode: string | null; started: boolean }
export interface TableInvite { fromId: string; fromName: string; photo: string | null; game: TableGame; roomCode: string }

export type FriendRequestResult = "requested" | "accepted" | "alreadyRequested" | "alreadyFriends" | "notFound" | "self"
    | "tooManyFriends" | "tooManyRequests";
export type InviteResult = "sent" | "notSignedIn" | "notFriends" | "friendOffline" | "notSeated" | "tableStarted" | "tooSoon";

const codeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const friendCodeLength = 8;

/** Keeps only characters a friend code can hold, upper-cased, so pasting "abcd-efgh" works. */
export function cleanFriendCode(text: string): string {
    return [...text.toUpperCase()].filter(character => codeCharacters.includes(character)).join("").slice(0, friendCodeLength);
}

/** "ABCDEFGH" → "ABCD EFGH", easier to read aloud. */
export function spacedCode(code: string): string {
    return code.length > 4 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

/** "#/friends?add=ABCDEFGH" → the code, or null. */
export function addCodeFromHash(hash: string): string | null {
    const query = hash.split("?")[1];
    if (!query) return null;
    const code = cleanFriendCode(new URLSearchParams(query).get("add") ?? "");
    return code.length === friendCodeLength ? code : null;
}

export function friendLink(code: string, location: Pick<Location, "origin" | "pathname">): string {
    return `${location.origin}${location.pathname}#/friends?add=${code}`;
}


/** One short line under a friend's name. */
export function presenceLabel(presence: FriendPresence | undefined): string {
    if (!presence || presence.state === "offline") return t("Офлайн");
    if (presence.state === "online") return t("Онлайн");
    const game = tableGameNames[presence.game ?? "belote"];
    return presence.started ? t("Играе {game}", { game }) : t("Чака на маса за {game}", { game });
}

export const requestResultText: Record<FriendRequestResult, string> = {
    requested: t("Поканата за приятелство е изпратена."),
    accepted: t("Вече сте приятели."),
    alreadyRequested: t("Вече изпрати покана на този играч."),
    alreadyFriends: t("Вече сте приятели."),
    notFound: t("Няма играч с този код."),
    self: t("Това е твоят собствен код."),
    tooManyFriends: t("Достигна максимума от 200 приятели."),
    tooManyRequests: t("Имаш 20 чакащи покани. Изчакай някой да отговори.")
};

export const inviteResultText: Record<InviteResult, string> = {
    sent: t("Поканата е изпратена."),
    notSignedIn: t("Влез в профила си, за да каниш приятели."),
    notFriends: t("Можеш да каниш само приятели."),
    friendOffline: t("Приятелят вече не е онлайн."),
    notSeated: t("Седни на маса, преди да каниш."),
    tableStarted: t("Играта вече е започнала."),
    tooSoon: t("Вече покани този приятел. Опитай след малко.")
};

/** Friends split into the page's groups: at a table, online, offline, each sorted by name. */
export function groupFriends(friends: FriendPerson[], presence: Record<string, FriendPresence>) {
    const byName = (a: FriendPerson, b: FriendPerson) => a.name.localeCompare(b.name, "bg");
    const state = (friend: FriendPerson) => presence[friend.id]?.state ?? "offline";
    return {
        playing: friends.filter(friend => state(friend) === "playing").sort(byName),
        online: friends.filter(friend => state(friend) === "online").sort(byName),
        offline: friends.filter(friend => state(friend) === "offline").sort(byName)
    };
}
