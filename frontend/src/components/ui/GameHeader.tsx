import AccountButton from "../AccountButton";
import Brand from "./Brand";
import SiteMenu from "./SiteMenu";
import { labels } from "../../services/uiText";

/**
 * The header of both games' screens outside the table: back to all games, the centred wordmark and the account.
 * The sides are absolutely placed, so the wordmark stays centred whatever they hold.
 */
export default function GameHeader({ onHome, account }: { onHome?: () => void; account: boolean }) {
    return <header className="relative flex h-16 shrink-0 items-center justify-center border-b border-felt-700 pt-[env(safe-area-inset-top)]">
        {onHome && <button type="button" onClick={onHome} aria-label={labels.allGames} title={labels.allGames}
            className="absolute left-0 grid size-11 cursor-pointer place-items-center rounded-full text-gold-500 transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-gold-400">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5m6-6-6 6 6 6" /></svg>
        </button>}
        <Brand size="sm" />
        {account && <>
            <AccountButton className="absolute right-0 max-sm:hidden" />
            <SiteMenu className="!absolute right-0 sm:hidden" />
        </>}
    </header>;
}
