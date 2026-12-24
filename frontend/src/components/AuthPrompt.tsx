import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { closeAuthPrompt, setNewPassword, useAccount } from "../services/account";
import { minPasswordLength } from "../services/accountText";
import AccountDialog from "./AccountDialog";
import DialogOverlay from "./ui/DialogOverlay";

const input = "mt-1.5 min-h-11 w-full rounded-lg border border-[#466052] bg-[#0b1812] px-3 text-[#f6f4eb] outline-none transition focus:border-[#e5be78]";
const primary = "min-h-11 w-full cursor-pointer rounded-xl bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-wait disabled:opacity-60";

// Shown on any page after a reset, confirmation or Google link brings the player back: the new-password form,
// or what went wrong with the link. Rendered once, beside SocialLayer.
export default function AuthPrompt() {
    const account = useAccount();
    const [retry, setRetry] = useState<"signIn" | "forgot" | null>(null);

    if (retry) return <AccountDialog initialMode={retry} onClose={() => setRetry(null)} />;
    if (account.prompt === "newPassword" && account.status === "signedIn") return <NewPassword />;
    if (account.prompt === "resetFailed" || account.prompt === "signInFailed") {
        const reset = account.prompt === "resetFailed";
        return <Sheet title={reset ? "Линкът не работи" : "Входът не успя"} onClose={closeAuthPrompt}>
            <p className="text-sm leading-6 text-[#d6e0d9]">
                {reset
                    ? "Линкът за нова парола е изтекъл, вече е използван или е отворен в друг браузър. Поискай нов и го отвори в браузъра, от който го поиска."
                    : "Не успяхме да те впишем с Google. Опитай отново."}
            </p>
            <button type="button" className={`${primary} mt-5`} onClick={() => { closeAuthPrompt(); setRetry(reset ? "forgot" : "signIn"); }}>
                {reset ? "Поискай нов линк" : "Опитай отново"}
            </button>
        </Sheet>;
    }
    if (account.prompt === "confirmed" || account.prompt === "confirmFailed") {
        const confirmed = account.prompt === "confirmed";
        return <Sheet title={confirmed ? "Имейлът е потвърден" : "Линкът не работи"} onClose={closeAuthPrompt}>
            <p className="text-sm leading-6 text-[#d6e0d9]">
                {confirmed
                    ? "Влез с имейла и паролата си, за да започнеш."
                    : "Линкът е изтекъл или вече е използван. Влез с имейла и паролата си. Ако имейлът още не е потвърден, ще можеш да поискаш нов линк."}
            </p>
            <button type="button" className={`${primary} mt-5`} onClick={() => { closeAuthPrompt(); setRetry("signIn"); }}>Влез</button>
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
        if (next.length < minPasswordLength) { setError(`Паролата трябва да е поне ${minPasswordLength} знака.`); return; }
        if (next !== repeat) { setError("Паролите не съвпадат."); return; }
        setBusy(true);
        setError(null);
        const failure = await setNewPassword(next);
        setBusy(false);
        if (failure) setError(failure);
        else setDone(true);
    }

    if (done) return <Sheet title="Паролата е сменена" onClose={closeAuthPrompt}>
        <p className="text-sm leading-6 text-[#d6e0d9]">Вече си в профила. Следващия път влез с новата парола.</p>
        <button type="button" className={`${primary} mt-5`} onClick={closeAuthPrompt}>Продължи</button>
    </Sheet>;

    return <Sheet title="Нова парола" subtitle="Задай парола, с която да влизаш занапред." onClose={closeAuthPrompt}>
        <form noValidate onSubmit={event => void submit(event)} className="space-y-3">
            <label className="block text-sm text-[#b5c2b9]">Нова парола
                <input ref={first} type="password" autoComplete="new-password" value={next} onChange={event => setNext(event.target.value)} className={input} />
                <span className="mt-1 block text-xs">Поне {minPasswordLength} знака.</span>
            </label>
            <label className="block text-sm text-[#b5c2b9]">Повтори паролата
                <input type="password" autoComplete="new-password" value={repeat} onChange={event => setRepeat(event.target.value)} className={input} />
            </label>
            {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
            <button type="submit" disabled={busy || !next || !repeat} className={primary}>{busy ? "Момент…" : "Запази паролата"}</button>
        </form>
    </Sheet>;
}

function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <DialogOverlay onClose={onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="auth-prompt-title"
                className="score-sheet-enter relative max-h-dvh w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-2xl border border-[#29463b] bg-[#11201b] p-5 text-[#f6f4eb] shadow-2xl sm:rounded-2xl sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="auth-prompt-title" className="text-lg font-semibold">{title}</h2>
                        {subtitle && <p className="mt-0.5 text-xs text-[#b5c2b9]">{subtitle}</p>}
                    </div>
                    <button type="button" aria-label="Затвори" onClick={onClose}
                        className="-mr-2 -mt-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-xl text-[#b5c2b9] hover:bg-white/10">×</button>
                </div>
                {children}
            </section>
        </DialogOverlay>
    );
}
