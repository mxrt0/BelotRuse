import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { closeAuthPrompt, setNewPassword, useAccount } from "../services/account";
import { minPasswordLength } from "../services/accountText";
import AccountDialog from "./AccountDialog";
import DialogOverlay from "./ui/DialogOverlay";
import { t } from "../services/i18n";

const input = "mt-1.5 min-h-11 w-full rounded-xl border border-line bg-felt-950 px-3 text-ink outline-none transition focus:border-gold-500";
const primary = "min-h-11 w-full cursor-pointer rounded-xl bg-gold-500 px-4 text-sm font-semibold text-felt-950 transition hover:bg-gold-400 disabled:cursor-wait disabled:opacity-60";

// Shown on any page after a reset, confirmation or Google link brings the player back: the new-password form,
// or what went wrong with the link. Rendered once, beside SocialLayer.
export default function AuthPrompt() {
    const account = useAccount();
    const [retry, setRetry] = useState<"signIn" | "forgot" | null>(null);

    if (retry) return <AccountDialog initialMode={retry} onClose={() => setRetry(null)} />;
    if (account.prompt === "newPassword" && account.status === "signedIn") return <NewPassword />;
    if (account.prompt === "resetFailed" || account.prompt === "signInFailed") {
        const reset = account.prompt === "resetFailed";
        return <Sheet title={reset ? t("Линкът не работи") : t("Входът не успя")} onClose={closeAuthPrompt}>
            <p className="text-sm leading-6 text-soft">
                {reset
                    ? t("Линкът за нова парола е изтекъл, вече е използван или е отворен в друг браузър. Поискай нов и го отвори в браузъра, от който го поиска.")
                    : t("Не успяхме да те впишем с Google. Опитай отново.")}
            </p>
            <button type="button" className={`${primary} mt-5`} onClick={() => { closeAuthPrompt(); setRetry(reset ? "forgot" : "signIn"); }}>
                {reset ? t("Поискай нов линк") : t("Опитай отново")}
            </button>
        </Sheet>;
    }
    if (account.prompt === "confirmed" || account.prompt === "confirmFailed") {
        const confirmed = account.prompt === "confirmed";
        return <Sheet title={confirmed ? t("Имейлът е потвърден") : t("Линкът не работи")} onClose={closeAuthPrompt}>
            <p className="text-sm leading-6 text-soft">
                {confirmed
                    ? t("Влез с имейла и паролата си, за да започнеш.")
                    : t("Линкът е изтекъл или вече е използван. Влез с имейла и паролата си. Ако имейлът още не е потвърден, ще можеш да поискаш нов линк.")}
            </p>
            <button type="button" className={`${primary} mt-5`} onClick={() => { closeAuthPrompt(); setRetry("signIn"); }}>{t("Влез##account")}</button>
        </Sheet>;
    }
    return null;
}

function NewPassword() {
    const [next, setNext] = useState("");
    const [repeat, setRepeat] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const first = useRef<HTMLInputElement>(null);

    useEffect(() => { first.current?.focus(); }, []);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (next.length < minPasswordLength) { setError(t("Паролата трябва да е поне {minPasswordLength} знака.", { minPasswordLength })); return; }
        if (next !== repeat) { setError(t("Паролите не съвпадат.")); return; }
        setBusy(true);
        setError(null);
        const failure = await setNewPassword(next);
        setBusy(false);
        if (failure) setError(failure);
        else setDone(true);
    }

    if (done) return <Sheet title={t("Паролата е сменена")} onClose={closeAuthPrompt}>
        <p className="text-sm leading-6 text-soft">{t("Вече си в профила.")}</p>
        <button type="button" className={`${primary} mt-5`} onClick={closeAuthPrompt}>{t("Продължи")}</button>
    </Sheet>;

    return <Sheet title={t("Нова парола")} onClose={closeAuthPrompt}>
        <form noValidate onSubmit={event => void submit(event)} className="space-y-3">
            <label className="block text-sm text-soft">{t("Нова парола")}
                <input ref={first} type="password" autoComplete="new-password" value={next} onChange={event => setNext(event.target.value)} className={input} />
                <span className="mt-1 block text-xs">{t("Поне {minPasswordLength} знака.", { minPasswordLength })}</span>
            </label>
            <label className="block text-sm text-soft">{t("Повтори паролата")}
                <input type="password" autoComplete="new-password" value={repeat} onChange={event => setRepeat(event.target.value)} className={input} />
            </label>
            {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
            <button type="submit" disabled={busy || !next || !repeat} className={primary}>{busy ? t("Момент…") : t("Запази паролата")}</button>
        </form>
    </Sheet>;
}

function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
    return (
        <DialogOverlay onClose={onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="auth-prompt-title"
                className="score-sheet-enter relative max-h-dvh w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-2xl border border-felt-700 bg-felt-900 p-5 text-ink shadow-2xl sm:rounded-2xl sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="auth-prompt-title" className="text-lg font-semibold">{title}</h2>
                        {subtitle && <p className="mt-0.5 text-xs text-soft">{subtitle}</p>}
                    </div>
                    <button type="button" aria-label={t("Затвори")} onClick={onClose}
                        className="-mr-2 -mt-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-xl text-soft hover:bg-white/10">×</button>
                </div>
                {children}
            </section>
        </DialogOverlay>
    );
}
