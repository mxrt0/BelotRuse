// The details the legal pages need. Fill these in before launch: the operator is whoever runs the site
// (a person or a company) and answers privacy requests.
export const legal = {
    operatorName: "Мартин Терзиев",
    contactEmail: "contact@martinterziev.dev",
    // Where Supabase keeps the database (Supabase dashboard → Project Settings → General → Region). It is shown in brackets, so no brackets here.
    databaseRegion: "ЕС, Франкфурт",
    updated: "24 декември 2026 г."
} as const;

export type LegalPage = "privacy" | "terms" | "refunds" | "cookies";

export const legalPages: readonly { id: LegalPage; title: string; href: string }[] = [
    { id: "privacy", title: "Поверителност", href: "#/privacy" },
    { id: "terms", title: "Условия за ползване", href: "#/terms" },
    { id: "refunds", title: "Връщане на суми", href: "#/refunds" },
    { id: "cookies", title: "Бисквитки и съхранение", href: "#/cookies" }
];

/** True while a placeholder above is still unfilled. */
export const legalDetailsMissing = Object.values(legal).some(value => value.startsWith("["));
