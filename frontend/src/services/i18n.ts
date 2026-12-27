// The site's language. Bulgarian is written in the code and is the key: t("Влез"). The address decides: "/" is Bulgarian and
// "/en/" English. The English page (built by vite.config.ts) loads src/i18n/en/ with a script that runs before the app, so
// t() also works in module-level constants and Bulgarian visitors never download it.
export type Language = "bg" | "en";
/** An English text, or [parameter, one, other] when it depends on a count. */
export type Translation = string | readonly [string, string, string];
export type Dictionary = Readonly<Record<string, Translation>>;
type Params = Record<string, string | number | boolean | null | undefined>;

const storageKey = "belotruse.language";

/** The other language's address when that is the one the player chose; null to stay. Only the two home addresses take part. */
export function chosenAddress(saved: string | null | undefined, { pathname, search, hash }: Pick<Location, "pathname" | "search" | "hash">): string | null {
    if (pathname === "/" && saved === "en") return `/en/${search}${hash}`;
    if (pathname === "/en/" && saved === "bg") return `/${search}${hash}`;
    return null;
}

/** Opens the chosen language if this is the other one's page. True when the browser is leaving. */
export function openChosenLanguage(): boolean {
    let saved: string | null = null;
    try { saved = globalThis.localStorage?.getItem(storageKey) ?? null; } catch { /* Storage is blocked: the address decides. */ }
    const address = chosenAddress(saved, window.location);
    if (address) window.location.replace(address);
    return !!address;
}

const dictionary = (globalThis as { kartarenaEnglish?: Dictionary }).kartarenaEnglish;

export const language: Language = dictionary ? "en" : "bg";
/** For dates, numbers and capital letters. */
export const locale = language === "en" ? "en-GB" : "bg-BG";

/** Remembers the language and opens the same page in it. */
export function switchLanguage(next: Language): void {
    try { globalThis.localStorage?.setItem(storageKey, next); } catch { /* Storage is blocked: nothing to remember it in. */ }
    window.location.assign((next === "en" ? "/en/" : "/") + window.location.search + window.location.hash);
}

function fill(text: string, params?: Params): string {
    return params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => {
        if (!(name in params)) return whole;
        const value = params[name];
        return value === null || value === undefined || typeof value === "boolean" ? "" : String(value);
    }) : text;
}

/** The text for a key from a dictionary; undefined when it isn't there. */
export function translate(from: Dictionary, key: string, params?: Params): string | undefined {
    const found = Object.hasOwn(from, key) ? from[key] : undefined;
    if (found === undefined) return undefined;
    return fill(typeof found === "string" ? found : Number(params?.[found[0]]) === 1 ? found[1] : found[2], params);
}

/**
 * A text in the player's language: t("Остават {left} знака", { left }). "Влез##join" tells apart one Bulgarian text with two
 * English ones; what follows ## is never shown.
 */
export function t(key: string, params?: Params): string {
    if (dictionary) {
        const text = translate(dictionary, key, params);
        if (text !== undefined) return text;
    }
    const context = key.indexOf("##");
    return fill(context < 0 ? key : key.slice(0, context), params);
}

/**
 * A Bulgarian text the server wrote, in the player's language; null when it has no English one. src/i18n/en/server.ts holds
 * them, with {n} for a number, and tests/i18n.test.mjs finds them in the C#.
 */
export function serverText(text: string): string | null {
    if (!dictionary) return text;
    return translate(dictionary, text) ?? translate(dictionary, text.replace(/\d+/, "{n}"), { n: text.match(/\d+/)?.[0] }) ?? null;
}

/** Data from the server with its own Bulgarian names (bots, players without a name) in the player's language. */
export function fromServer<T>(data: T): T {
    if (!dictionary) return data;
    if (typeof data === "string") return (/^(Бот |Играч$)/.test(data) ? serverText(data) ?? data : data) as T; // bg-only
    if (Array.isArray(data)) return data.map(fromServer) as T;
    return data && typeof data === "object" ? Object.fromEntries(Object.entries(data).map(([key, value]) => [key, fromServer(value)])) as T : data;
}

/** Every text of some prepared data, such as the lesson, in the player's language. */
export function everyText<T>(data: T): T {
    if (!dictionary) return data;
    if (typeof data === "string") return t(data) as T; // bg-only
    if (Array.isArray(data)) return data.map(everyText) as T;
    return data && typeof data === "object" ? Object.fromEntries(Object.entries(data).map(([key, value]) => [key, everyText(value)])) as T : data;
}

/** Shown to everyone once every page is in English; until then only to someone who already has the site in English. */
export const languageSwitchReady = language === "en";
