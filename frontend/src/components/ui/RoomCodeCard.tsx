import { useState } from "react";
import type { ReactNode } from "react";
import { useCopyFeedback } from "../../hooks/useCopyFeedback";
import { tableGameNames } from "../../services/invite";
import type { TableGame } from "../../services/invite";
import { brand } from "../../services/brand";
import { t } from "../../services/i18n";

/**
 * The lobby's first job: the room code (tap to copy) and a gold "Покани" that shares or copies the invite link.
 * Anything else for the row (a leave button) goes in children, after them.
 */
export default function RoomCodeCard({ code, game, width = "max-w-2xl", children }: { code: string; game: TableGame; width?: string; children?: ReactNode }) {
    const copy = useCopyFeedback();
    const [failed, setFailed] = useState(false);
    const link = `${window.location.origin}${window.location.pathname}#/${game}?room=${encodeURIComponent(code)}`;
    const note = (text: string) => <span key={copy.count} role="status" className="copy-feedback">{text}</span>;

    async function write(text: string, mark: string) {
        try {
            await navigator.clipboard.writeText(text);
            copy.mark(mark);
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }

    async function share() {
        if (navigator.share) {
            try {
                await navigator.share({ title: brand.name, text: t("Ела да играем {tableGameNames}! Код на масата: {code}", { tableGameNames: tableGameNames[game], code }), url: link });
                return;
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
            }
        }
        await write(link, `link:${code}`);
    }

    return <div className={`mx-auto mb-4 ${width}`}>
        {/* With more buttons in the row, a phone gives the code a line of its own. */}
        <div className="flex flex-wrap items-stretch gap-2 min-[430px]:flex-nowrap">
            <button type="button" onClick={() => void write(code, code)}
                className={`flex min-h-14 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-xl border border-felt-700 bg-felt-800 px-4 text-left transition hover:border-gold-500/50 ${children ? "max-[429px]:basis-full" : ""}`}>
                <span className="min-w-0">
                    <span className="block whitespace-nowrap text-xs text-muted">{t("Код на масата")}</span>
                    <span className="selectable block font-mono text-2xl font-extrabold tracking-[0.15em] sm:text-3xl">{code}</span>
                    <span className="sr-only">{t("Копирай кода")}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-gold-400">
                    {copy.copied === code ? note(t("Копирано ✓")) : <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="7" y="7" width="10" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /></svg>}
                </span>
            </button>
            <button type="button" onClick={() => void share()}
                className={`flex min-h-14 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gold-500 px-4 text-sm font-bold text-felt-950 transition hover:bg-gold-400 ${children ? "max-[429px]:grow" : ""}`}>
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13V3m-4 4 4-4 4 4M4 11v4a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4" /></svg>
                {copy.copied === `link:${code}` ? note(t("Копиран ✓")) : t("Покани")}
            </button>
            {children}
        </div>
        {failed && <p role="alert" className="mt-2 text-center text-xs text-red-300">{t("Не успяхме да копираме. Изпрати кода ръчно.")}</p>}
    </div>;
}
