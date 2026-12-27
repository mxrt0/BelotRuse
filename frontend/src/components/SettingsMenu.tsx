import { useEffect, useId, useRef, useState } from "react";
import { updateSettings, useSettings } from "../services/settings";
import { unlockAudio, playCardSound } from "../services/sound";
import { cardBacks, felts, isPremiumTheme } from "../services/theme";
import { useAccount } from "../services/account";
import { t } from "../services/i18n";

/** A small crown on premium swatches; locked ones are dimmed. */
function PremiumMark({ locked }: { locked: boolean }) {
    return <span aria-hidden="true" className={`pointer-events-none absolute -right-1 -top-1.5 text-[11px] leading-none ${locked ? "grayscale" : ""}`}>👑</span>;
}

type Toggle = "sound" | "vibration" | "ascending";

const options: { key: Toggle; label: string; on: string; off: string }[] = [
    { key: "sound", label: t("Звуци"), on: t("Вкл."), off: t("Изкл.") },
    { key: "vibration", label: t("Вибрация при ход"), on: t("Вкл."), off: t("Изкл.") },
    { key: "ascending", label: t("Подреждане на картите"), on: t("Възходящо"), off: t("Низходящо") }
];

// Card sorting only applies to Belote hands, so the poker table leaves it out.
export default function SettingsMenu({ game = "belote" }: { game?: "belote" | "poker" | "santase" }) {
    const account = useAccount();
    // Premium themes only make sense where accounts exist.
    const premiumShown = account.status === "signedIn" || account.status === "guest";
    const settings = useSettings();
    const panelId = useId();
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return;
        function dismissOutside(event: PointerEvent) {
            if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
        }
        function dismissOnEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") return;
            setOpen(false);
            trigger.current?.focus();
        }
        document.addEventListener("pointerdown", dismissOutside);
        document.addEventListener("keydown", dismissOnEscape);
        return () => {
            document.removeEventListener("pointerdown", dismissOutside);
            document.removeEventListener("keydown", dismissOnEscape);
        };
    }, [open]);

    function toggle(key: Toggle) {
        const value = !settings[key];
        updateSettings({ [key]: value });
        if (key === "sound" && value) {
            unlockAudio();
            playCardSound();
        }
    }

    return (
        <div ref={root} className="relative">
            <button ref={trigger} type="button" aria-label={t("Настройки")} title={t("Настройки")} aria-expanded={open}
                aria-controls={open ? panelId : undefined} onClick={() => setOpen(value => !value)}
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
                </svg>
            </button>
            {open && <div id={panelId} role="group" aria-label={t("Настройки")}
                className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-white/15 bg-[#102b23] p-1.5 text-sm text-paper shadow-xl">
                {options.filter(option => game === "belote" || option.key !== "ascending").map(option => (
                    <button key={option.key} type="button" role="switch" aria-checked={settings[option.key]}
                        aria-label={`${option.label}: ${settings[option.key] ? option.on : option.off}`}
                        onClick={() => toggle(option.key)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10">
                        <span>{option.label}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${settings[option.key] ? "bg-gold-500 text-felt-950" : "bg-white/10 text-muted"}`}>
                            {settings[option.key] ? option.on : option.off}
                        </span>
                    </button>
                ))}
                <div className="mt-1 border-t border-white/10 px-3 pb-2 pt-3">
                    {premiumShown && !account.premium && <p className="mb-2 text-[11px] leading-4 text-muted">{t("Темите с 👑 са за премиум.")}</p>}
                    <p id={`${panelId}-felt`} className="mb-2 text-xs text-muted">{t("Маса##felt")}</p>
                    <div role="radiogroup" aria-labelledby={`${panelId}-felt`} className="flex flex-wrap gap-2">
                        {felts.filter(felt => premiumShown || !isPremiumTheme(felt.id)).map(felt => {
                            const locked = isPremiumTheme(felt.id) && !account.premium;
                            return <button key={felt.id} type="button" role="radio" aria-checked={settings.felt === felt.id} disabled={locked}
                                aria-label={locked ? t("{label} (премиум)", { label: felt.label }) : felt.label} title={locked ? t("{label} · премиум", { label: felt.label }) : felt.label}
                                onClick={() => updateSettings({ felt: felt.id })}
                                className={`relative size-8 cursor-pointer rounded-full border-2 transition disabled:cursor-not-allowed disabled:opacity-40 ${settings.felt === felt.id ? "border-white ring-2 ring-white/30" : "border-white/20 enabled:hover:scale-110"}`}
                                style={{ background: `radial-gradient(circle at 40% 35%, ${felt.vars["--felt-light"]}, ${felt.vars["--felt-dark"]})` }}>
                                {isPremiumTheme(felt.id) && <PremiumMark locked={locked} />}
                            </button>;
                        })}
                    </div>
                    <p id={`${panelId}-back`} className="mb-2 mt-3 text-xs text-muted">{t("Гръб на картите")}</p>
                    <div role="radiogroup" aria-labelledby={`${panelId}-back`} className="flex flex-wrap gap-2">
                        {cardBacks.filter(back => premiumShown || !isPremiumTheme(back.id)).map(back => {
                            const locked = isPremiumTheme(back.id) && !account.premium;
                            return <button key={back.id} type="button" role="radio" aria-checked={settings.cardBack === back.id} disabled={locked}
                                aria-label={locked ? t("{label} (премиум)", { label: back.label }) : back.label} title={locked ? t("{label} · премиум", { label: back.label }) : back.label}
                                onClick={() => updateSettings({ cardBack: back.id })}
                                className={`relative h-10 w-7 cursor-pointer rounded border-2 p-0.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${settings.cardBack === back.id ? "ring-2 ring-white" : "enabled:hover:-translate-y-0.5"}`}
                                style={{ borderColor: back.vars["--back-border"], background: back.vars["--back-bg"] }}>
                                <span aria-hidden="true" className="block h-full w-full rounded-sm"
                                    style={{ background: `repeating-linear-gradient(45deg, ${back.vars["--back-stripe"]} 0 1px, ${back.vars["--back-bg"]} 1px 4px)` }} />
                                {isPremiumTheme(back.id) && <PremiumMark locked={locked} />}
                            </button>;
                        })}
                    </div>
                </div>
            </div>}
        </div>
    );
}
