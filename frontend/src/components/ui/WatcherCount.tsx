import { t } from "../../services/i18n";
/** An eye with the number of spectators watching the room. */
export default function WatcherCount({ count }: { count: number }) {
    if (count <= 0) return null;
    return <span title={t("Зрители: {count}", { count })} aria-label={t("Зрители: {count}", { count })}
        className="flex items-center gap-1 text-xs tabular-nums text-muted">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" /><circle cx="10" cy="10" r="2.2" />
        </svg>
        {count}
    </span>;
}
