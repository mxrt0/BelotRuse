import { useEffect, useId, useRef, useState } from "react";
import { updateSettings, useSettings } from "../services/settings";
import type { TableSettings } from "../services/settings";
import { unlockAudio, playCardSound } from "../services/sound";

const options: { key: keyof TableSettings; label: string; on: string; off: string }[] = [
    { key: "sound", label: "Звуци", on: "Вкл.", off: "Изкл." },
    { key: "vibration", label: "Вибрация при ход", on: "Вкл.", off: "Изкл." },
    { key: "ascending", label: "Подреждане на картите", on: "Възходящо", off: "Низходящо" }
];

export default function SettingsMenu() {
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

    function toggle(key: keyof TableSettings) {
        const value = !settings[key];
        updateSettings({ [key]: value });
        if (key === "sound" && value) {
            unlockAudio();
            playCardSound();
        }
    }

    return (
        <div ref={root} className="relative">
            <button ref={trigger} type="button" aria-label="Настройки" title="Настройки" aria-expanded={open}
                aria-controls={open ? panelId : undefined} onClick={() => setOpen(value => !value)}
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
                </svg>
            </button>
            {open && <div id={panelId} role="group" aria-label="Настройки"
                className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-white/15 bg-[#102b23] p-1.5 text-sm text-[#fff9eb] shadow-xl">
                {options.map(option => (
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
            </div>}
        </div>
    );
}
