import { useId } from "react";
import { legal, legalPages } from "../../services/legal";
import { rulesPages } from "../../services/rulesPages";
import { LogoMark } from "./Brand";
import { brand } from "../../services/brand";
import { t } from "../../services/i18n";

const groups: readonly { title: string; links: readonly { href: string; title: string }[] }[] = [
    { title: t("Игри"), links: [
        { href: rulesPages.belote.path, title: t("Правила на белота") },
        { href: rulesPages.poker.path, title: t("Правила на покера") },
        { href: rulesPages.santase.path, title: t("Правила на сантасето") }
    ] },
    { title: t("Общност"), links: [
        { href: "#/cups", title: t("Седмични турнири") },
        { href: "#/leagues", title: t("Лиги") },
        { href: "#/leaderboard", title: t("Класиране") },
        { href: "#/premium", title: t("Премиум") }
    ] },
    { title: t("Правна информация"), links: [...legalPages, { href: `mailto:${legal.contactEmail}`, title: t("Контакт") }] }
];

// The rules links go to the pre-rendered pages, which search engines can follow and index.
/** Links at the bottom of the home, profile, leaderboard and legal pages. */
export default function SiteFooter() {
    const id = useId();
    return <footer className="mt-12 border-t border-felt-700/70 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 text-sm text-muted">
        <nav aria-label={t("Връзки")} className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
            <div className="col-span-2 flex items-center gap-3 md:col-span-1 md:flex-col md:items-start">
                <LogoMark className="size-10" />
                <p className="text-xs">© {new Date().getFullYear()} {brand.name}</p>
            </div>
            {groups.map((group, index) => <div key={group.title}>
                <h2 id={`${id}-${index}`} className="font-semibold text-soft">{group.title}</h2>
                <ul aria-labelledby={`${id}-${index}`} className="mt-2 grid gap-1">
                    {group.links.map(link => <li key={link.href}>
                        <a href={link.href} className="inline-flex min-h-8 items-center underline-offset-4 transition hover:text-gold-400 hover:underline">{link.title}</a>
                    </li>)}
                </ul>
            </div>)}
        </nav>
    </footer>;
}
