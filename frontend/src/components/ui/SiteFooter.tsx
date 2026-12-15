import { legalPages } from "../../services/legal";
import { rulesPages } from "../../services/rulesPages";

const links = [
    { href: rulesPages.belote.path, title: "Правила на белота" },
    { href: rulesPages.poker.path, title: "Правила на покера" },
    { href: "#/leaderboard", title: "Класиране" },
    ...legalPages
];

// The rules links go to the pre-rendered pages, which search engines can follow and index.
/** Links at the bottom of the home, profile, leaderboard and legal pages. */
export default function SiteFooter() {
    return <footer className="mt-12 border-t border-felt-700 py-8 text-sm text-muted">
        <nav aria-label="Връзки">
            <ul className="flex flex-wrap justify-center gap-x-6 gap-y-3">
                {links.map(link => <li key={link.href}>
                    <a href={link.href} className="underline-offset-4 transition hover:text-gold-400 hover:underline">{link.title}</a>
                </li>)}
            </ul>
        </nav>
        <p className="mt-5 text-center text-xs text-muted/80">© {new Date().getFullYear()} BelotRuse · Игра за забавление, без истински пари.</p>
    </footer>;
}
