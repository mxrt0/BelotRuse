import { useState } from "react";
import AccountButton from "../AccountButton";
import Brand from "./Brand";
import CreateMenu from "./CreateMenu";
import { createButton as createStyle, PlusIcon } from "./topbarStyles";
import Drawer from "./Drawer";
import LanguageSwitch from "./LanguageSwitch";
import SiteMenu, { MenuCreate } from "./SiteMenu";
import TopbarFrame from "./TopbarFrame";
import { useAccount } from "../../services/account";
import { useSocial } from "../../services/social";
import { unreadTotal } from "../../services/messages";
import { createHash, gameNames, gameOf } from "../../services/siteNav";
import type { GameSection, Section } from "../../services/siteNav";
import { t } from "../../services/i18n";

/**
 * The site's topbar: sections, the open game's own create action (elsewhere a chooser that names each game), and the account.
 * On phones the sections and the create action move into a drawer.
 */
export default function SiteTopbar({ active, create, locked = false }: {
    active?: Section;
    /** In a game's lobby: opens that game's create form. */
    create?: { game: GameSection; onCreate: () => void };
    locked?: boolean;
}) {
    const account = useAccount();
    const social = useSocial();
    const alerts = (social.data?.incoming.length ?? 0) + unreadTotal(social.conversations);
    const [menu, setMenu] = useState(false);
    const accounts = account.status !== "off";

    const game = create?.game ?? gameOf(active);
    // Inside a game the button names it: this one never asks which game.
    const createLabel = game && <><PlusIcon />{t("Създай маса")}<span className="-ml-0.5 hidden xl:inline">{t("за {gameNames}", { gameNames: gameNames[game] })}</span></>;
    const createClass = `${createStyle} hidden lg:inline-flex`;

    return <>
        <TopbarFrame active={active} accounts={accounts} badges={{ friends: alerts }} locked={locked}
            menu={<button type="button" onClick={() => setMenu(true)} aria-expanded={menu}
                aria-label={alerts > 0 ? t("Меню, {alerts} {word}", { alerts, word: alerts === 1 ? t("ново известие") : t("нови известия") }) : t("Меню")}
                className="relative grid size-11 cursor-pointer place-items-center rounded-full border border-white/10 text-gold-400 transition hover:border-gold-500/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400">
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 6h13M3.5 10h13M3.5 14h13" /></svg>
                {alerts > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-2.5 rounded-full bg-gold-500 ring-2 ring-felt-950" />}
            </button>}
            right={<>{create ? <button type="button" onClick={create.onCreate} className={createClass}>{createLabel}</button>
                : game ? <a href={createHash(game)} className={createClass}>{createLabel}</a> : <CreateMenu />}<LanguageSwitch /><AccountButton /></>} />

        {menu && <Drawer title={t("Меню")} heading={<Brand />} onClose={() => setMenu(false)}
            footer={<MenuCreate active={create?.game ?? active} onCreate={create && (() => { setMenu(false); create.onCreate(); })} onNavigate={() => setMenu(false)} />}>
            <SiteMenu active={active} accounts={accounts} premium={account.status === "signedIn" && account.premium} requests={alerts} onNavigate={() => setMenu(false)} />
        </Drawer>}
    </>;
}
