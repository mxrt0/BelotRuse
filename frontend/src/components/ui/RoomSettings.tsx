import type { ReactNode } from "react";
import { labels } from "../../services/uiText";

/** The lobby's collapsed settings: the summary line shows the current choices, the body holds the controls. */
export default function RoomSettings({ summary, children }: { summary: string; children: ReactNode }) {
    return <details className="group mt-4 rounded-xl border border-felt-700 bg-felt-900/40">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-4 text-sm transition hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1 py-2">
                <span className="block font-semibold text-ink">{labels.roomSettings}</span>
                <span className="block truncate text-xs text-muted">{summary}</span>
            </span>
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg>
        </summary>
        <div className="px-4 pb-4 [&>*:first-child]:mt-1">{children}</div>
    </details>;
}

/** One short line under a start button that is disabled, saying what is still missing. */
export function StartHint({ children }: { children: ReactNode }) {
    return <p className="mt-2 text-center text-xs text-muted">{children}</p>;
}
