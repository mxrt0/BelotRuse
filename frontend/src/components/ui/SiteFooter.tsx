import { legal, legalPages } from "../../services/legal";
import { rulesPages } from "../../services/rulesPages";
import { LogoMark } from "./Brand";
import { brand } from "../../services/brand";

const links = [
    { href: rulesPages.belote.path, title: "Правила на белота" },
    { href: rulesPages.poker.path, title: "Правила на покера" },
    { href: rulesPages.santase.path, title: "Правила на сантасето" },
    { href: "#/cups", title: "Седмични купи" },
    { href: "#/leagues", title: "Лиги" },
    { href: "#/premium", title: "Премиум" },
    { href: "#/leaderboard", title: "Класиране" },
    ...legalPages,
    { href: `mailto:${legal.contactEmail}`, title: "Контакт" }
];

// The rules links go to the pre-rendered pages, which search engines can follow and index.
/** Links at the bottom of the home, profile, leaderboard and legal pages. */
export default function SiteFooter() {
    return <footer className="mt-12 border-t border-felt-700/70 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-xs text-muted">
        <LogoMark className="mx-auto mb-5 size-12" />
        <nav aria-label="Връзки">
            <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
                {links.map(link => <li key={link.href}>
                    <a href={link.href} className="inline-flex min-h-6 items-center underline-offset-4 transition hover:text-gold-400 hover:underline">{link.title}</a>
                </li>)}
            </ul>
        </nav>
        <p className="mt-4 text-center text-muted">© {new Date().getFullYear()} {brand.name} · Игра за забавление, без истински пари.</p>
    </footer>;
}
