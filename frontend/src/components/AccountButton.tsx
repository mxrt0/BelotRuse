import { useEffect, useRef, useState } from "react";
import { saveDisplayName, signOut, useAccount } from "../services/account";
import { defaultLook } from "../services/appearance";
import { useSettings } from "../services/settings";
import AccountDialog from "./AccountDialog";
import PlayerAvatar from "./PlayerAvatar";

// A small pill for the corner of a header: "Вход" for guests, the player's avatar and name once signed in.
// It renders nothing while accounts load or when the site runs without them.
export default function AccountButton({ className = "" }: { className?: string }) {
    const account = useAccount();
    const settings = useSettings();
    const [dialog, setDialog] = useState<"signIn" | "signUp" | null>(null);
    const [menu, setMenu] = useState(false);
    const [name, setName] = useState("");
    const [saved, setSaved] = useState(false);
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

    const pill = "flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-[#e5be78]/45 bg-[#0b1812]/70 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10";

    // Phones only have room beside the logo for one button; the sign-in form links to sign-up.
    if (account.status === "guest") return (
        <div className={`flex items-center gap-2 ${className}`}>
            <button type="button" onClick={() => setDialog("signIn")} className={`${pill} px-3.5`}>Вход</button>
            <button type="button" onClick={() => setDialog("signUp")}
                className="hidden min-h-9 cursor-pointer items-center rounded-full bg-[#e5be78] px-3.5 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] sm:flex">
                Регистрация
            </button>
            {dialog && <AccountDialog initialMode={dialog} onClose={() => setDialog(null)} />}
        </div>
    );

    const shownName = account.displayName || account.email?.split("@")[0] || "Профил";
    return (
        // The caller's className positions the button (usually absolute); without one it stays relative for the menu.
        <div ref={root} className={className || "relative"}>
            <button type="button" aria-haspopup="true" aria-expanded={menu} aria-label={`Профил: ${shownName}`}
                onClick={() => { setMenu(open => !open); setName(account.displayName); setSaved(false); }}
                className={`${pill} p-1 sm:max-w-44 sm:pr-3`}>
                <span className="size-7 shrink-0"><PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} className="rounded-full" /></span>
                <span className="hidden truncate sm:inline">{shownName}</span>
            </button>
            {menu && <div role="dialog" aria-label="Профил"
                className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[#466052] bg-[#0b1812] p-3 text-left text-sm text-[#d6e0d9] shadow-xl">
                <p className="truncate font-semibold text-[#f6f4eb]">{shownName}</p>
                <p className="truncate text-xs text-[#b5c2b9]">{account.email}</p>
                <form className="mt-3" onSubmit={event => {
                    event.preventDefault();
                    void saveDisplayName(name).then(ok => setSaved(ok));
                }}>
                    <label className="block text-xs text-[#b5c2b9]">Име в играта
                        <span className="mt-1 flex gap-2">
                            <input maxLength={24} value={name} autoComplete="nickname" onChange={event => { setName(event.target.value); setSaved(false); }}
                                className="min-h-9 min-w-0 flex-1 rounded-lg border border-[#466052] bg-[#11201b] px-2.5 text-sm text-[#f6f4eb] outline-none focus:border-[#e5be78]" />
                            <button type="submit" disabled={!name.trim() || name.trim() === account.displayName}
                                className="cursor-pointer rounded-lg border border-[#e5be78]/50 px-3 text-xs font-semibold text-[#e5be78] disabled:cursor-default disabled:opacity-40">
                                {saved ? "✓" : "Запази"}
                            </button>
                        </span>
                    </label>
                </form>
                <button type="button" onClick={() => { setMenu(false); void signOut(); }}
                    className="mt-3 min-h-9 w-full cursor-pointer rounded-lg border border-white/15 text-sm hover:bg-white/5">Изход</button>
            </div>}
        </div>
    );
}
