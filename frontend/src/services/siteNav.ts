// The site's sections, in topbar order. Plain data, so the pre-rendered rules pages can draw the same bar.
export type Section = "tables" | "belote" | "poker" | "santase" | "cups" | "friends" | "leaderboard";
export type GameSection = "belote" | "poker" | "santase";

export const gameNames: Record<GameSection, string> = { belote: "Белот", poker: "Покер", santase: "Сантасе" };

/** The section as a game, or undefined for pages outside one. */
export const gameOf = (section?: Section): GameSection | undefined => section && section in gameNames ? section as GameSection : undefined;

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

export type MoreSection = "leagues" | "premium";

/** Menu-only places that don't earn a topbar slot. Both need accounts. */
export const moreNav: readonly { id: MoreSection; label: string; hash: string }[] = [
    { id: "leagues", label: "Лиги", hash: "#/leagues" },
    { id: "premium", label: "Премиум", hash: "#/premium" }
];

/** The menu's rules links; `of` completes "Правила на …" for screen readers. */
export const rulesNav: readonly { label: string; of: string; hash: string }[] = [
    { label: "Белот", of: "белота", hash: "#/belote/rules" },
    { label: "Покер", of: "покера", hash: "#/poker/rules" },
    { label: "Сантасе", of: "сантасето", hash: "#/santase/rules" }
];

/** Each game's own create action; there is no create that ignores the game. */
export const createLabels: Record<GameSection, string> = {
    belote: "Създай маса за Белот",
    poker: "Създай маса за Покер",
    santase: "Създай маса за Сантасе"
};

/** The address that opens a game with its create form ready. */
export const createHash = (game: GameSection) => `#/${game}?create`;
