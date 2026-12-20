// The site's sections, in topbar order. Plain data, so the pre-rendered rules pages can draw the same bar.
export type Section = "tables" | "belote" | "poker" | "santase" | "cups" | "friends" | "leaderboard";
export type GameSection = "belote" | "poker" | "santase";

export interface NavItem {
    id: Section;
    label: string;
    hash: string;
    /** Shown only when the site runs with accounts (cups, friends and the leaderboard need them). */
    accounts?: boolean;
    /** Only on wide desktops; phones and tablets reach it from the menu. */
    wide?: boolean;
}

export const siteNav: readonly NavItem[] = [
    { id: "tables", label: "Маси", hash: "#/tables" },
    { id: "belote", label: "Белот", hash: "#/belote" },
    { id: "poker", label: "Покер", hash: "#/poker" },
    { id: "santase", label: "Сантасе", hash: "#/santase" },
    { id: "cups", label: "Турнири", hash: "#/cups", accounts: true },
    { id: "friends", label: "Приятели", hash: "#/friends", accounts: true },
    { id: "leaderboard", label: "Класиране", hash: "#/leaderboard", accounts: true, wide: true }
];

/** The menu's second group: places that don't earn a topbar slot. */
export const moreNav: readonly { label: string; hash: string; accounts?: boolean }[] = [
    { label: "Лиги", hash: "#/leagues", accounts: true },
    { label: "Премиум", hash: "#/premium", accounts: true },
    { label: "Правила на белота", hash: "#/belote/rules" },
    { label: "Правила на покера", hash: "#/poker/rules" },
    { label: "Правила на сантасето", hash: "#/santase/rules" }
];

/** Each game's own create action; there is no create that ignores the game. */
export const createLabels: Record<GameSection, string> = {
    belote: "Създай маса за Белот",
    poker: "Създай покер маса",
    santase: "Създай маса за Сантасе"
};

/** The address that opens a game and starts its create flow (name first, if it is missing). */
export const createHash = (game: GameSection) => `#/${game}?create`;
