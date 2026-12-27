import { language, languageSwitchReady, switchLanguage, t } from "../../services/i18n";
import type { Language } from "../../services/i18n";

const names: Record<Language, string> = { bg: "Български", en: "English" }; // bg-only

/** BG / EN in the topbar. Phones get one button that shows the other language. */
export default function LanguageSwitch() {
    if (!languageSwitchReady) return null;
    const other: Language = language === "bg" ? "en" : "bg";
    return <>
        <button type="button" lang={other} onClick={() => switchLanguage(other)} aria-label={`${other.toUpperCase()} — ${names[other]}`}
            className="min-h-9 min-w-8 cursor-pointer rounded-lg text-xs font-semibold text-soft transition hover:text-ink focus-visible:outline-2 focus-visible:outline-gold-400 sm:hidden">
            {other.toUpperCase()}
        </button>
        <div role="group" aria-label={t("Език")} className="hidden items-center text-xs font-semibold sm:flex">
            {(["bg", "en"] as const).map((code, index) => <span key={code} className="flex items-center">
                {index > 0 && <span aria-hidden="true" className="h-3 w-px bg-white/15" />}
                <button type="button" lang={code} aria-pressed={code === language} aria-label={`${code.toUpperCase()} — ${names[code]}`}
                    onClick={() => { if (code !== language) switchLanguage(code); }}
                    className="min-h-9 cursor-pointer rounded-lg px-2 text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-gold-400 aria-pressed:cursor-default aria-pressed:text-gold-400">
                    {code.toUpperCase()}
                </button>
            </span>)}
        </div>
    </>;
}
