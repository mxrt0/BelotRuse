import type { ReactNode } from "react";
import Brand from "./Brand";
import { brand } from "../../services/brand";
import { siteNav } from "../../services/siteNav";
import type { Section } from "../../services/siteNav";
import { homePath, t } from "../../services/i18n";

/**
 * The topbar's layout without any account or social code, so the pre-rendered rules pages can use it too.
 * Phones: a three-column grid that keeps the wordmark centred whatever the sides hold.
 * Desktop (lg and up): wordmark, the sections, then the right-hand side, across the window rather than the page's
 * width, so the logo stays near the edge.
 */
export default function TopbarFrame({ active, accounts, staticLinks = false, badges, menu, right, locked = false }: {
    active?: Section;
    /** Whether cups, friends and the leaderboard exist on this server. */
    accounts: boolean;
    /** Absolute links ("/#/..." or "/en/#/..."), for pages served outside the app. */
    staticLinks?: boolean;
    /** A count shown on a section (friend requests). */
    badges?: Partial<Record<Section, number>>;
    menu?: ReactNode;
    right?: ReactNode;
    /** At a lobby or a quick-match search: only the wordmark, so a stray tap can't leave the table. */
    locked?: boolean;
}) {
    const href = (hash: string) => staticLinks ? homePath + hash : hash;
    const items = siteNav.filter(item => accounts || !item.accounts);

    return <header className="sticky top-0 z-40 shrink-0 border-b border-white/[0.07] bg-felt-950/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-page lg:max-w-[120rem] grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-6 lg:flex lg:h-[68px] lg:gap-6 lg:px-6">
            <div className="justify-self-start lg:hidden">{!locked && menu}</div>
            {locked
                ? <span className="lg:mr-auto"><Brand /></span>
                : <a href={href("#/")} aria-label={t("{name}, начало", { name: brand.name })} className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400">
                    <Brand />
                </a>}
            {!locked && <nav aria-label={t("Раздели на сайта")} className="hidden self-stretch lg:flex">
                {/* A short hairline between the brand and the sections: 24px from the logo, 24px from the first label. */}
                <span aria-hidden="true" className="mr-3 h-10 w-px self-center bg-[#8fb5a2]/20" />
                <ul className="flex">
                    {items.map(item => {
                        const current = item.id === active;
                        const count = badges?.[item.id] ?? 0;
                        return <li key={item.id} className={`flex ${item.wide ? "hidden xl:flex" : ""}`}>
                            <a href={href(item.hash)} aria-current={current ? "page" : undefined}
                                aria-label={count ? t("{label}, {count} нови", { label: item.label, count }) : undefined}
                                className="group relative flex items-center gap-1.5 px-2 text-sm font-medium text-soft xl:px-2.5 min-[90rem]:px-3 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400 aria-[current=page]:bg-gradient-to-t aria-[current=page]:from-emerald-400/[0.16] aria-[current=page]:to-transparent aria-[current=page]:text-ink">
                                {item.label}
                                {count > 0 && <span aria-hidden="true" className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold-500 px-1 text-[11px] font-bold tabular-nums text-felt-950">{count}</span>}
                                <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-0.5 transition-opacity ${current
                                    ? "bg-emerald-400 opacity-100"
                                    : "bg-white/20 opacity-0 group-hover:opacity-100"}`} />
                            </a>
                        </li>;
                    })}
                </ul>
            </nav>}
            <div className="flex lg:min-w-0 items-center justify-self-end gap-1 sm:gap-2 lg:ml-auto lg:gap-3">{!locked && right}</div>
        </div>
    </header>;
}
