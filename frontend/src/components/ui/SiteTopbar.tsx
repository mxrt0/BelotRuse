import { useState } from "react";
import AccountButton from "../AccountButton";
import Brand from "./Brand";
import Drawer from "./Drawer";
import SiteMenu from "./SiteMenu";
import TopbarFrame from "./TopbarFrame";
import { useAccount } from "../../services/account";
import { useSocial } from "../../services/social";
import { unreadTotal } from "../../services/messages";
import { createLabels } from "../../services/siteNav";
import type { GameSection, Section } from "../../services/siteNav";

const plus = <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M10 4.5v11M4.5 10h11" /></svg>;

/**
 * The site's topbar: sections, the open game's own create action, and the account.
 * On phones the sections move into a drawer, and the create action sits at the top of the lobby instead.
 */
export default function SiteTopbar({ active, create, locked = false }: {
    active?: Section;
    /** Inside a game section: that game's create flow. */
    create?: { game: GameSection; onCreate: () => void };
    locked?: boolean;
}) {
    const account = useAccount();
    const social = useSocial();
    const requests = (social.data?.incoming.length ?? 0) + unreadTotal(social.conversations);
    const [menu, setMenu] = useState(false);
    const accounts = account.status !== "off";

    const createButton = (className: string) => create && <button type="button"
        onClick={() => { setMenu(false); create.onCreate(); }}
        className={`min-h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gold-500 px-4 text-sm font-bold text-felt-950 shadow-[0_6px_22px_#e5be7840] transition hover:bg-gold-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 ${className}`}>
        {plus}{createLabels[create.game]}
    </button>;

    return <>
        <TopbarFrame active={active} accounts={accounts} badges={{ friends: requests }} locked={locked}
            menu={<button type="button" onClick={() => setMenu(true)} aria-expanded={menu}
                aria-label={requests > 0 ? `Меню, ${requests} ${requests === 1 ? "нова покана" : "нови покани"}` : "Меню"}
                className="relative grid size-11 cursor-pointer place-items-center rounded-full border border-white/10 text-gold-400 transition hover:border-gold-500/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400">
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 6h13M3.5 10h13M3.5 14h13" /></svg>
                {requests > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-2.5 rounded-full bg-gold-500 ring-2 ring-[#0b1413]" />}
            </button>}
            right={<>{createButton("hidden lg:inline-flex")}<AccountButton /></>} />

        {menu && <Drawer title="Меню" heading={<Brand />} onClose={() => setMenu(false)} footer={create ? createButton("flex w-full min-h-12") : undefined}>
            <SiteMenu active={active} accounts={accounts} requests={requests} onNavigate={() => setMenu(false)} />
        </Drawer>}
    </>;
}
