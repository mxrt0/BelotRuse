import { useEffect, useState } from "react";
import { t } from "../../services/i18n";

/** A small spinning ring. The label is read by screen readers; pass visible text beside it if needed. */
export function Spinner({ label = t("Зареждане"), className = "size-5" }: { label?: string; className?: string }) {
    return <span role={label ? "status" : undefined} className="inline-flex items-center">
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} animate-spin text-gold-500 motion-reduce:animate-none`} fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        {label && <span className="sr-only">{label}</span>}
    </span>;
}

/** A centred spinner for a page or card that is still loading. */
export function LoadingBlock({ className = "py-12" }: { className?: string }) {
    return <div className={`flex justify-center ${className}`}><Spinner className="size-6" /></div>;
}

/** Grey placeholder rows with the height of the list they stand in for, so nothing jumps when it loads. */
export function SkeletonRows({ count = 2, className = "h-14" }: { count?: number; className?: string }) {
    return <div aria-busy="true" className="grid gap-2">
        <span className="sr-only" role="status">{t("Зареждане")}</span>
        {Array.from({ length: count }, (_, index) => <div key={index}
            className={`${className} animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.04] motion-reduce:animate-none`} />)}
    </div>;
}

/**
 * Says the game server isn't connected, but only after a short grace period so a quick reconnect shows nothing.
 * After a longer wait it adds what to do about it.
 */
export function ConnectionNotice({ connected, className = "" }: { connected: boolean; className?: string }) {
    const [stage, setStage] = useState<0 | 1 | 2>(0);
    useEffect(() => {
        if (connected) return;
        const show = window.setTimeout(() => setStage(1), 1500);
        const help = window.setTimeout(() => setStage(2), 12000);
        return () => { window.clearTimeout(show); window.clearTimeout(help); setStage(0); };
    }, [connected]);
    if (connected || stage === 0) return null;
    return <div role="status" className={`mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-gold-500/30 bg-felt-900/95 px-4 py-2 text-sm text-gold-400 shadow-lg ${className}`}>
        <span className="flex items-center gap-2"><Spinner label="" className="size-4" />{t("Свързване със сървъра…")}</span>
        {stage === 2 && <button type="button" onClick={() => window.location.reload()}
            className="min-h-8 cursor-pointer rounded-full px-2 font-semibold text-ink underline underline-offset-4 hover:text-gold-400">
            {t("Презареди")}
        </button>}
    </div>;
}
