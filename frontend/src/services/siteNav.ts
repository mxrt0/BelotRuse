// The site's sections, in topbar order. Plain data, so the pre-rendered rules pages can draw the same bar.
import { t } from "./i18n.ts";
export type Section = "tables" | "belote" | "poker" | "santase" | "cups" | "friends" | "leaderboard";
export type GameSection = "belote" | "poker" | "santase";

export const gameNames: Record<GameSection, string> = { belote: t("Белот"), poker: t("Покер"), santase: t("Сантасе") };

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
    { id: "tables", label: t("Маси"), hash: "#/tables" },
    { id: "belote", label: t("Белот"), hash: "#/belote" },
    { id: "poker", label: t("Покер"), hash: "#/poker" },
    { id: "santase", label: t("Сантасе"), hash: "#/santase" },
    { id: "cups", label: t("Турнири"), hash: "#/cups", accounts: true },
    { id: "friends", label: t("Приятели"), hash: "#/friends", accounts: true },
    { id: "leaderboard", label: t("Класиране"), hash: "#/leaderboard", accounts: true, wide: true }
];

export type MoreSection = "leagues" | "premium";

/** Menu-only places that don't earn a topbar slot. Both need accounts. */
export const moreNav: readonly { id: MoreSection; label: string; hash: string }[] = [
    { id: "leagues", label: t("Лиги"), hash: "#/leagues" },
    { id: "premium", label: t("Премиум"), hash: "#/premium" }
];

/** The menu's rules links; `of` completes "Правила на …" for screen readers. */
export const rulesNav: readonly { label: string; of: string; hash: string }[] = [
    { label: t("Белот"), of: t("белота"), hash: "#/belote/rules" },
    { label: t("Покер"), of: t("покера"), hash: "#/poker/rules" },
    { label: t("Сантасе"), of: t("сантасето"), hash: "#/santase/rules" }
];

/** Each game's own create action; there is no create that ignores the game. */
export const createLabels: Record<GameSection, string> = {
    belote: t("Създай маса за Белот"),
    poker: t("Създай маса за Покер"),
    santase: t("Създай маса за Сантасе")
};

/** The address that opens a game with its create form ready. */
export const createHash = (game: GameSection) => `#/${game}?create`;
