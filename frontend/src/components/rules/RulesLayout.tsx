import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import TopbarFrame from "../ui/TopbarFrame";
import type { GameSection } from "../../services/siteNav";
import { language, t } from "../../services/i18n";
import { englishRulesPages, rulesPages } from "../../services/rulesPages";

export interface RulesSection<Id extends string> { id: Id; title: string }

const otherLanguage = "inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-soft transition hover:text-ink";

// In the app the sections fold and the nav scrolls. With staticPage (the pre-rendered /pravila/... pages,
// served without app JavaScript) everything is open and the nav uses plain anchor links.
export default function RulesLayout<Id extends string>({ sections, render, title, intro, section, playLabel, playHref, pageHref, topbar, staticPage = false, extra }: {
    sections: readonly RulesSection<Id>[];
    render: (id: Id) => ReactNode;
    title: string;
    intro: string;
    /** The game these rules belong to, marked in the topbar. */
    section: GameSection;
    /** The call to action on the static page, e.g. "Играй белот онлайн". */
    playLabel: string;
    playHref: string;
    /** The pre-rendered page with the same rules, linked from the app. */
    pageHref: string;
    /** The app's topbar (with the account); the pre-rendered page draws a plain one instead. */
    topbar?: ReactNode;
    staticPage?: boolean;
    /** Shown under the introduction, such as the way to the lesson. */
    extra?: ReactNode;
}) {
    const [wide] = useState(() => staticPage || window.matchMedia("(min-width: 1024px)").matches);
    const [open, setOpen] = useState<Set<Id>>(() => new Set(wide ? sections.map(section => section.id) : [sections[0].id]));
    const [active, setActive] = useState<Id>(sections[0].id);
    const refs = useRef(new Map<Id, HTMLElement>());

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    useEffect(() => {
        const observer = new IntersectionObserver(entries => {
            const visible = entries.filter(entry => entry.isIntersecting)
                .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (visible) setActive(visible.target.id.replace("rules-", "") as Id);
        }, { rootMargin: "-20% 0px -70% 0px" });
        refs.current.forEach(element => observer.observe(element));
        return () => observer.disconnect();
    }, [sections]);

    function show(id: Id) {
        setOpen(previous => new Set(previous).add(id));
        setActive(id);
        requestAnimationFrame(() => refs.current.get(id)?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"
        }));
    }

    function toggle(id: Id) {
        setOpen(previous => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }

    return (
        <main className="min-h-dvh bg-felt-950 text-ink selection:bg-amber-400/30">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
            {topbar ?? <TopbarFrame active={section} accounts staticLinks={staticPage}
                right={<>
                    {language === "en"
                        ? <a href={rulesPages[section].path} lang="bg" aria-label="BG — Български" className={otherLanguage}>BG</a> // bg-only
                        : <a href={englishRulesPages[section].path} lang="en" aria-label="EN — English" className={otherLanguage}>EN</a>}
                    <a href={playHref} className="inline-flex min-h-10 items-center rounded-full bg-gold-500 px-4 text-sm font-bold text-felt-950 transition hover:bg-gold-400">{t("Играй")}</a>
                </>} />}
            <div className="relative mx-auto max-w-6xl px-4 sm:px-8">

                <div className="py-8 sm:py-12">
                    <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
                    <p className="mt-3 max-w-2xl text-muted">{intro}</p>
                    {extra}
                    {staticPage
                        ? <a href={playHref} className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-gold-500 px-5 text-sm font-semibold text-felt-950 transition hover:bg-gold-400">{playLabel}</a>
                        : <a href={pageHref} className="mt-3 inline-flex min-h-6 items-center text-sm text-gold-400 underline-offset-4 hover:underline">{t("Отвори като отделна страница")}</a>}
                </div>

                <nav aria-label={t("Раздели")} className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-4 mb-6 overflow-x-auto border-b border-felt-700 bg-felt-950/95 px-4 py-2 backdrop-blur [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
                    <ul className="flex gap-1.5">
                        {sections.map(section => (
                            <li key={section.id}>
                                <NavLink staticPage={staticPage} id={section.id} current={active === section.id} onShow={show}
                                    className="block cursor-pointer min-h-9 whitespace-nowrap rounded-full border border-felt-700 px-3 py-1.5 text-xs font-medium text-muted transition aria-[current]:border-gold-500 aria-[current]:bg-gold-500/15 aria-[current]:text-gold-400">
                                    {section.title}
                                </NavLink>
                            </li>
                        ))}
                    </ul>
                </nav>

                <div className="grid gap-10 pb-20 lg:grid-cols-[220px_1fr]">
                    <nav aria-label={t("Раздели")} className="hidden lg:block">
                        <ol className="sticky top-24 space-y-1 border-l border-felt-700">
                            {sections.map((section, index) => (
                                <li key={section.id}>
                                    <NavLink staticPage={staticPage} id={section.id} current={active === section.id} onShow={show}
                                        className="-ml-px flex w-full cursor-pointer items-baseline gap-3 border-l-2 border-transparent py-1.5 pl-4 text-left text-sm text-muted transition hover:text-white aria-[current]:border-gold-500 aria-[current]:text-gold-400">
                                        <span className="w-4 text-xs tabular-nums opacity-80">{index + 1}</span>{section.title}
                                    </NavLink>
                                </li>
                            ))}
                        </ol>
                    </nav>

                    <div className="min-w-0 space-y-4">
                        {sections.map((section, index) => {
                            const expanded = open.has(section.id);
                            return (
                                <section key={section.id} id={`rules-${section.id}`} aria-labelledby={`rules-${section.id}-title`}
                                    ref={element => { if (element) refs.current.set(section.id, element); else refs.current.delete(section.id); }}
                                    className="scroll-mt-32 rounded-2xl border border-felt-700 bg-felt-800/80 shadow-xl shadow-black/10 lg:scroll-mt-24">
                                    <h2 id={`rules-${section.id}-title`}>
                                        {staticPage
                                            ? <span className="flex w-full items-center gap-4 px-5 py-4 sm:px-7 sm:py-5">
                                                <SectionNumber index={index} /><span className="flex-1 text-lg font-semibold sm:text-xl">{section.title}</span>
                                            </span>
                                            : <button type="button" onClick={() => toggle(section.id)} aria-expanded={expanded}
                                                aria-controls={`rules-${section.id}-body`}
                                                className="flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left sm:px-7 sm:py-5">
                                                <SectionNumber index={index} />
                                                <span className="flex-1 text-lg font-semibold sm:text-xl">{section.title}</span>
                                                <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 text-muted transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                                            </button>}
                                    </h2>
                                    {expanded && <div id={`rules-${section.id}-body`} className="selectable px-5 pb-6 sm:px-7 sm:pb-7 sm:pl-[4.75rem]">
                                        {render(section.id)}
                                    </div>}
                                </section>
                            );
                        })}
                    </div>
                </div>
            </div>
        </main>
    );
}


function SectionNumber({ index }: { index: number }) {
    return <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold-500/15 text-sm font-bold tabular-nums text-gold-400">{index + 1}</span>;
}

function NavLink<Id extends string>({ staticPage, id, current, onShow, className, children }: {
    staticPage: boolean; id: Id; current: boolean; onShow: (id: Id) => void; className: string; children: ReactNode;
}) {
    if (staticPage) return <a href={`#rules-${id}`} className={className}>{children}</a>;
    return <button type="button" onClick={() => onShow(id)} aria-current={current ? "true" : undefined} className={className}>{children}</button>;
}
