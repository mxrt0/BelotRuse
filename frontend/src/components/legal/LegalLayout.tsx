import { useEffect } from "react";
import type { ReactNode } from "react";
import Brand from "../ui/Brand";
import SiteFooter from "../ui/SiteFooter";
import { legal, legalDetailsMissing, legalPages } from "../../services/legal";
import type { LegalPage } from "../../services/legal";

/** One section of a legal page: a numbered heading and its text. */
export function Clause({ title, children }: { title: string; children: ReactNode }) {
    return <section className="mt-9">
        <h2 className="text-lg font-semibold text-ink sm:text-xl">{title}</h2>
        <div className="mt-3 space-y-3 leading-relaxed text-[#d6e0d9] [&_a]:text-gold-400 [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink [&_ul]:space-y-1.5">
            {children}
        </div>
    </section>;
}

/** The shared frame for the privacy, terms and cookie pages. */
export default function LegalLayout({ page, title, intro, children, onBack }: {
    page: LegalPage;
    title: string;
    intro: string;
    children: ReactNode;
    onBack: () => void;
}) {
    useEffect(() => { window.scrollTo(0, 0); }, [page]);
    return <main className="min-h-dvh bg-felt-950 text-ink selection:bg-amber-400/30">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_75%)]" />
        <div className="relative mx-auto max-w-3xl px-5 sm:px-8">
            <header className="flex h-20 items-center justify-between border-b border-felt-700">
                <button type="button" onClick={onBack}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted transition hover:bg-white/5 hover:text-white">
                    <span aria-hidden="true">←</span> Назад
                </button>
                <a href="#/" aria-label="Начало"><Brand size="sm" /></a>
                <span className="w-16" aria-hidden="true" />
            </header>

            <nav aria-label="Правни страници" className="mt-6 flex flex-wrap gap-2">
                {legalPages.map(item => <a key={item.id} href={item.href} aria-current={item.id === page ? "page" : undefined}
                    className="rounded-full border border-felt-700 px-3 py-1.5 text-xs font-medium text-muted transition hover:text-white aria-[current=page]:border-gold-500 aria-[current=page]:bg-gold-500/15 aria-[current=page]:text-gold-400">
                    {item.title}
                </a>)}
            </nav>

            <article className="py-8 sm:py-10">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
                <p className="mt-2 text-sm text-muted">В сила от {legal.updated}</p>
                {legalDetailsMissing && <p role="note" className="mt-4 rounded-lg border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm text-gold-400">
                    Данните на оператора все още не са попълнени.
                </p>}
                <p className="mt-6 leading-relaxed text-[#d6e0d9]">{intro}</p>
                {children}
            </article>
            <SiteFooter />
        </div>
    </main>;
}
