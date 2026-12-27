// Table colours are CSS variables on <html>; index.css holds the defaults (green felt, blue backs).
import { t } from "./i18n.ts";
export const felts = [
    { id: "green", label: t("Зелено"), swatch: "#1f6b4d", vars: {
        "--felt-base": "#13563f", "--felt-light": "#237a56", "--felt-mid": "#14583f", "--felt-dark": "#0a342a",
        "--felt-border": "#63796d", "--felt-label": "rgb(21 69 54 / .85)", "--felt-panel": "#0b3026",
        "--felt-panel-hover": "#184838", "--felt-panel-active": "#214e3d", "--felt-menu": "#102b23" } },
    { id: "burgundy", label: t("Бордо"), swatch: "#7a2c3d", vars: {
        "--felt-base": "#5a1f2b", "--felt-light": "#8a3346", "--felt-mid": "#5c2030", "--felt-dark": "#2e0e16",
        "--felt-border": "#8a6670", "--felt-label": "rgb(66 20 31 / .85)", "--felt-panel": "#33121b",
        "--felt-panel-hover": "#4d1c29", "--felt-panel-active": "#5c2232", "--felt-menu": "#2b0f17" } },
    { id: "navy", label: t("Нощно синьо"), swatch: "#264a75", vars: {
        "--felt-base": "#1a3556", "--felt-light": "#2c5585", "--felt-mid": "#1b3758", "--felt-dark": "#0b1a2e",
        "--felt-border": "#61748c", "--felt-label": "rgb(20 40 66 / .85)", "--felt-panel": "#0e2038",
        "--felt-panel-hover": "#183256", "--felt-panel-active": "#1f3b63", "--felt-menu": "#0d1c31" } },
    { id: "graphite", label: t("Графит"), swatch: "#41474d", vars: {
        "--felt-base": "#2f3438", "--felt-light": "#4a5157", "--felt-mid": "#30353a", "--felt-dark": "#15181b",
        "--felt-border": "#6f767c", "--felt-label": "rgb(36 40 44 / .85)", "--felt-panel": "#1c2023",
        "--felt-panel-hover": "#2b3034", "--felt-panel-active": "#353b40", "--felt-menu": "#191c1f" } },
    // Premium felts.
    { id: "mahogany", label: t("Махагон"), swatch: "#6b3a1f", premium: true, vars: {
        "--felt-base": "#4f2a16", "--felt-light": "#7d4524", "--felt-mid": "#522c18", "--felt-dark": "#26130a",
        "--felt-border": "#9a7558", "--felt-label": "rgb(62 32 16 / .85)", "--felt-panel": "#2c170b",
        "--felt-panel-hover": "#462512", "--felt-panel-active": "#552e17", "--felt-menu": "#25140a" } },
    { id: "midnight", label: t("Полунощ"), swatch: "#2b2350", premium: true, vars: {
        "--felt-base": "#211a3d", "--felt-light": "#3a2f6b", "--felt-mid": "#231c40", "--felt-dark": "#0f0b1f",
        "--felt-border": "#77709a", "--felt-label": "rgb(30 24 56 / .85)", "--felt-panel": "#151029",
        "--felt-panel-hover": "#241c45", "--felt-panel-active": "#2d2354", "--felt-menu": "#130f25" } }
] as const;

export const cardBacks = [
    { id: "blue", label: t("Синьо каре"), swatch: "#263d51", vars: {
        "--back-bg": "#263d51", "--back-stripe": "#536877", "--back-border": "#a3b4c6",
        "--back-inner": "rgb(142 162 184 / .7)", "--back-icon": "#c2ced8" } },
    { id: "red", label: t("Червено"), swatch: "#7a2330", vars: {
        "--back-bg": "#6e1f2a", "--back-stripe": "#9b4250", "--back-border": "#d6a3ab",
        "--back-inner": "rgb(192 136 145 / .7)", "--back-icon": "#f0d0d5" } },
    { id: "gold", label: t("Златно"), swatch: "#8c6d2c", vars: {
        "--back-bg": "#5b4416", "--back-stripe": "#8c6d2c", "--back-border": "#e5c88a",
        "--back-inner": "rgb(205 176 112 / .7)", "--back-icon": "#f5e2b5" } },
    { id: "forest", label: t("Тъмнозелено"), swatch: "#1c4636", vars: {
        "--back-bg": "#1c4636", "--back-stripe": "#3c6e59", "--back-border": "#9cc2b1",
        "--back-inner": "rgb(130 170 152 / .7)", "--back-icon": "#cfe3d9" } },
    // Premium card backs.
    { id: "royal", label: t("Кралско синьо"), swatch: "#1d2f7a", premium: true, vars: {
        "--back-bg": "#1a2a6c", "--back-stripe": "#3550b0", "--back-border": "#e5c88a",
        "--back-inner": "rgb(229 200 138 / .75)", "--back-icon": "#f5e2b5" } },
    { id: "onyx", label: t("Черно-златно"), swatch: "#17150f", premium: true, vars: {
        "--back-bg": "#14120d", "--back-stripe": "#3a3220", "--back-border": "#d9b36a",
        "--back-inner": "rgb(217 179 106 / .7)", "--back-icon": "#e9cf94" } }
] as const;

export type FeltId = typeof felts[number]["id"];
export type CardBackId = typeof cardBacks[number]["id"];

export function isFelt(value: unknown): value is FeltId {
    return felts.some(felt => felt.id === value);
}

export function isCardBack(value: unknown): value is CardBackId {
    return cardBacks.some(back => back.id === value);
}

export function isPremiumTheme(id: string): boolean {
    return [...felts, ...cardBacks].some(item => item.id === id && "premium" in item && item.premium);
}

/** The felt and back to show: premium ones fall back to the defaults once premium ends. */
export function allowedTheme(felt: FeltId, cardBack: CardBackId, premium: boolean): { felt: FeltId; cardBack: CardBackId } {
    return {
        felt: premium || !isPremiumTheme(felt) ? felt : "green",
        cardBack: premium || !isPremiumTheme(cardBack) ? cardBack : "blue"
    };
}

export function applyTheme(felt: FeltId, cardBack: CardBackId, root: HTMLElement = document.documentElement): void {
    for (const [name, value] of Object.entries(felts.find(item => item.id === felt)!.vars)) root.style.setProperty(name, value);
    for (const [name, value] of Object.entries(cardBacks.find(item => item.id === cardBack)!.vars)) root.style.setProperty(name, value);
}
