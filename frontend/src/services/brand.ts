// The site's visible name, in one place. Renaming the site means changing this file and the
// share image (public/og-image.png); index.html, the manifest and the pre-rendered pages read it
// at build time (scripts/site.ts). Internal keys (belotruse_* storage, hub paths) stay as they are.
export const brand = {
    /** The name as written everywhere: titles, share sheets, the manifest. */
    name: "Kartarena",
    /** The wordmark in two parts; the second is drawn in gold. */
    wordmark: ["Karta", "rena"] as const,
    /** The page title and share title, with the name in Cyrillic as Bulgarian players search for it. */
    title: "Картарена – Белот, Сантасе и Покер онлайн",
    /** A short description for the installed app. */
    appDescription: "Белот, сантасе и покер с приятели"
} as const;
