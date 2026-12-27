import { useId, useState } from "react";
import { askToInstall, useInstall } from "../services/install";
import { brand } from "../services/brand";
import { track } from "../services/monitoring";
import { t } from "../services/i18n";

/** iPhone has no install button, so these are the steps in Safari's own menu. */
export function IphoneSteps() {
    return <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6 text-soft marker:font-semibold marker:text-gold-400">
        <li>{t("Натисни бутона за споделяне")} <svg viewBox="0 0 20 20" role="img" aria-label={t("квадрат със стрелка нагоре")} className="inline size-[18px] -translate-y-0.5 text-ink" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 12V2.500M7 5l3-3 3 3M6.500 8.500H4.500v9h11v-9h-2" /></svg> {t("в браузъра.")}</li>
        <li>{t("Избери добавянето към началния екран.")}</li>
        <li>{t("Отвори {name} от новата икона.", { name: brand.name })}</li>
    </ol>;
}

/** The menu's last row, only where the site can be added and isn't yet. */
export default function InstallRow({ className, iconClass }: { className: string; iconClass: string }) {
    const way = useInstall();
    const [open, setOpen] = useState(false);
    const id = useId();
    if (!way) return null;
    async function press() {
        if (way === "iphone") { setOpen(value => !value); return; }
        if (await askToInstall()) track("app_installed");
    }
    return <li>
        <button type="button" onClick={() => void press()} aria-expanded={way === "iphone" ? open : undefined} aria-controls={way === "iphone" ? id : undefined} className={`${className} cursor-pointer`}>
            <span className={`${iconClass} bg-white/[0.07] text-soft`}>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2.500" width="12" height="19" rx="2.500" /><path d="M12 8v6M9 11.500l3 3 3-3" /></svg>
            </span>
            <span className="flex-1">{t("Добави на началния екран")}</span>
        </button>
        {way === "iphone" && open && <div id={id} className="pb-3 pl-[52px] pr-2 pt-1"><IphoneSteps /></div>}
    </li>;
}
