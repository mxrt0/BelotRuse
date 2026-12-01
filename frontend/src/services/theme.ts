// Table colours are CSS variables on <html>; index.css holds the defaults (green felt, blue backs).
export const felts = [
    { id: "green", label: "Зелено", swatch: "#1f6b4d", vars: {
        "--felt-base": "#13563f", "--felt-light": "#237a56", "--felt-mid": "#14583f", "--felt-dark": "#0a342a",
        "--felt-border": "#63796d", "--felt-label": "rgb(21 69 54 / .85)", "--felt-panel": "#0b3026",
        "--felt-panel-hover": "#184838", "--felt-panel-active": "#214e3d", "--felt-menu": "#102b23" } },
    { id: "burgundy", label: "Бордо", swatch: "#7a2c3d", vars: {
        "--felt-base": "#5a1f2b", "--felt-light": "#8a3346", "--felt-mid": "#5c2030", "--felt-dark": "#2e0e16",
        "--felt-border": "#8a6670", "--felt-label": "rgb(66 20 31 / .85)", "--felt-panel": "#33121b",
        "--felt-panel-hover": "#4d1c29", "--felt-panel-active": "#5c2232", "--felt-menu": "#2b0f17" } },
    { id: "navy", label: "Нощно синьо", swatch: "#264a75", vars: {
        "--felt-base": "#1a3556", "--felt-light": "#2c5585", "--felt-mid": "#1b3758", "--felt-dark": "#0b1a2e",
        "--felt-border": "#61748c", "--felt-label": "rgb(20 40 66 / .85)", "--felt-panel": "#0e2038",
        "--felt-panel-hover": "#183256", "--felt-panel-active": "#1f3b63", "--felt-menu": "#0d1c31" } },
    { id: "graphite", label: "Графит", swatch: "#41474d", vars: {
        "--felt-base": "#2f3438", "--felt-light": "#4a5157", "--felt-mid": "#30353a", "--felt-dark": "#15181b",
        "--felt-border": "#6f767c", "--felt-label": "rgb(36 40 44 / .85)", "--felt-panel": "#1c2023",
        "--felt-panel-hover": "#2b3034", "--felt-panel-active": "#353b40", "--felt-menu": "#191c1f" } }
] as const;

export const cardBacks = [
    { id: "blue", label: "Синьо каре", swatch: "#263d51", vars: {
        "--back-bg": "#263d51", "--back-stripe": "#536877", "--back-border": "#a3b4c6",
        "--back-inner": "rgb(142 162 184 / .7)", "--back-icon": "#c2ced8" } },
    { id: "red", label: "Червено", swatch: "#7a2330", vars: {
        "--back-bg": "#6e1f2a", "--back-stripe": "#9b4250", "--back-border": "#d6a3ab",
        "--back-inner": "rgb(192 136 145 / .7)", "--back-icon": "#f0d0d5" } },
    { id: "gold", label: "Златно", swatch: "#8c6d2c", vars: {
        "--back-bg": "#5b4416", "--back-stripe": "#8c6d2c", "--back-border": "#e5c88a",
        "--back-inner": "rgb(205 176 112 / .7)", "--back-icon": "#f5e2b5" } },
    { id: "forest", label: "Тъмнозелено", swatch: "#1c4636", vars: {
        "--back-bg": "#1c4636", "--back-stripe": "#3c6e59", "--back-border": "#9cc2b1",
        "--back-inner": "rgb(130 170 152 / .7)", "--back-icon": "#cfe3d9" } }
] as const;

export type FeltId = typeof felts[number]["id"];
export type CardBackId = typeof cardBacks[number]["id"];

export function isFelt(value: unknown): value is FeltId {
    return felts.some(felt => felt.id === value);
}

export function isCardBack(value: unknown): value is CardBackId {
    return cardBacks.some(back => back.id === value);
}

export function applyTheme(felt: FeltId, cardBack: CardBackId, root: HTMLElement = document.documentElement): void {
    for (const [name, value] of Object.entries(felts.find(item => item.id === felt)!.vars)) root.style.setProperty(name, value);
    for (const [name, value] of Object.entries(cardBacks.find(item => item.id === cardBack)!.vars)) root.style.setProperty(name, value);
}
