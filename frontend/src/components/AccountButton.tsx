import { useEffect, useRef, useState } from "react";
import { signOut, useAccount } from "../services/account";
import { defaultLook } from "../services/appearance";
import { useSettings } from "../services/settings";
import AccountDialog from "./AccountDialog";
import PlayerAvatar from "./PlayerAvatar";
import { t } from "../services/i18n";

// A small pill for the corner of a header: "Вход" for guests, the player's avatar and name once signed in.
// It renders nothing while accounts load or when the site runs without them.
export default function AccountButton({ className = "" }: { className?: string }) {
    const account = useAccount();
    const settings = useSettings();
    const [dialog, setDialog] = useState<"signIn" | "signUp" | null>(null);
    const [menu, setMenu] = useState(false);
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!menu) return;
        const close = (event: Event) => {
            if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setMenu(false);
        };
        document.addEventListener("pointerdown", close);
        document.addEventListener("keydown", close);
        return () => {
            document.removeEventListener("pointerdown", close);
            document.removeEventListener("keydown", close);
        };
    }, [menu]);

    if (account.status === "loading" || account.status === "off") return null;

    const pill = "whitespace-nowrap flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-gold-500/45 bg-felt-950/70 text-sm font-semibold text-gold-500 transition hover:bg-gold-500/10";

    // Phones only have room beside the logo for one button, and the topbar's sections need the room on small
    // desktops; the sign-in form links to sign-up.
    if (account.status === "guest") return (
        <div className={`flex items-center gap-2 ${className}`}>
            <button type="button" onClick={() => setDialog("signIn")} className={`${pill} px-3 sm:px-3.5`}>{t("Вход")}</button>
            <button type="button" onClick={() => setDialog("signUp")}
                className="hidden min-h-9 cursor-pointer items-center rounded-full bg-gold-500 px-3.5 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 md:flex lg:hidden xl:flex">
                {t("Регистрация")}
            </button>
            {dialog && <AccountDialog initialMode={dialog} onClose={() => setDialog(null)} />}
        </div>
    );

    const shownName = account.displayName || account.email?.split("@")[0] || t("Профил");
    return (
        // The caller's className positions the button (usually absolute); without one it stays relative for the menu.
        <div ref={root} className={className || "relative"}>
            <button type="button" aria-haspopup="true" aria-expanded={menu} aria-label={t("Профил: {shownName}{word}", { shownName, word: account.premium ? t(", премиум") : "" })}
                onClick={() => setMenu(open => !open)}
                className={`${pill} p-1 sm:max-w-44 sm:pr-3 lg:max-w-32 min-[90rem]:max-w-44`}>
                <span className="relative size-7 shrink-0">
                    <PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} photo={account.photo} className="rounded-full" />
                    {account.premium && <span aria-hidden="true" title={t("Премиум")} className="absolute -right-1 -top-1.5 text-[11px] leading-none drop-shadow">👑</span>}
                </span>
                <span className="hidden truncate sm:inline">{shownName}</span>
            </button>
            {menu && <div role="dialog" aria-label={t("Профил")}
                className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-felt-950 p-3 text-left text-sm text-soft shadow-xl">
                <p className="truncate font-semibold text-ink">{shownName}</p>
                <p className="truncate text-xs text-soft">{account.email}</p>
                <a href="#/profile" onClick={() => setMenu(false)}
                    className="mt-3 flex min-h-9 w-full items-center justify-center rounded-xl bg-gold-500 text-sm font-semibold text-felt-950 hover:bg-gold-400">
                    {t("Профил и настройки")}
                </a>
                <button type="button" onClick={() => { setMenu(false); void signOut(); window.location.hash = "/"; }}
                    className="mt-2 flex min-h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.07] text-sm font-semibold text-red-300 transition hover:bg-red-500/[0.14] hover:text-red-200">
                    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /><path d="m12 6.5 3.5 3.5-3.5 3.5M15.5 10H8" />
                    </svg>
                    {t("Изход")}
                </button>
            </div>}
        </div>
    );
}
