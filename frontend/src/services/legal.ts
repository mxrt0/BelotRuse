// The details the legal pages need. Fill these in before launch: the operator is whoever runs the site
// (a person or a company) and answers privacy requests.
import { t } from "./i18n.ts";
export const legal = {
    operatorName: t("Мартин Терзиев"),
    contactEmail: "contact@martinterziev.dev",
    // Where Supabase keeps the database (Supabase dashboard → Project Settings → General → Region). It is shown in brackets, so no brackets here.
    databaseRegion: t("ЕС, Франкфурт"),
    updated: t("24 декември 2026 г.")
} as const;

export type LegalPage = "privacy" | "terms" | "refunds" | "cookies";

export const legalPages: readonly { id: LegalPage; title: string; href: string }[] = [
    { id: "privacy", title: t("Поверителност"), href: "#/privacy" },
    { id: "terms", title: t("Условия за ползване"), href: "#/terms" },
    { id: "refunds", title: t("Връщане на суми"), href: "#/refunds" },
    { id: "cookies", title: t("Бисквитки и съхранение"), href: "#/cookies" }
];

/** True while a placeholder above is still unfilled. */
export const legalDetailsMissing = Object.values(legal).some(value => value.startsWith("["));
