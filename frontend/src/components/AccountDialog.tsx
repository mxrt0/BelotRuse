import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { signIn, signUp } from "../services/account";
import { minPasswordLength, validEmail } from "../services/accountText";

type Mode = "signIn" | "signUp";

const input = "mt-1.5 min-h-11 w-full rounded-lg border border-[#466052] bg-[#0b1812] px-3 text-[#f6f4eb] outline-none transition focus:border-[#e5be78]";

// Sign-in / sign-up form. It opens only when the player taps "Вход"; guests can always close it.
export default function AccountDialog({ initialMode = "signIn", onClose }: { initialMode?: Mode; onClose: () => void }) {
    const [mode, setMode] = useState<Mode>(initialMode);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const emailInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        emailInput.current?.focus();
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

    function switchMode(next: Mode) {
        setMode(next);
        setError(null);
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!validEmail(email)) { setError("Въведете валиден имейл."); return; }
        if (mode === "signUp" && password.length < minPasswordLength) { setError(`Паролата трябва да е поне ${minPasswordLength} знака.`); return; }
        if (mode === "signUp" && !name.trim()) { setError("Въведете име."); return; }
        if (!password) { setError("Въведете парола."); return; }
        setBusy(true);
        setError(null);
        const result = mode === "signIn" ? await signIn(email, password) : await signUp(email, password, name);
        setBusy(false);
        if (result.ok) onClose();
        else setError(result.error);
    }


    return (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
            <button type="button" aria-label="Затвори" tabIndex={-1} onClick={onClose}
                className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]" />
            <section role="dialog" aria-modal="true" aria-labelledby="account-title"
                className="score-sheet-enter relative w-full max-w-sm rounded-t-2xl border border-[#29463b] bg-[#11201b] p-5 text-[#f6f4eb] shadow-2xl sm:rounded-2xl sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="account-title" className="text-lg font-semibold">{mode === "signIn" ? "Вход в профила" : "Нов профил"}</h2>
                        <p className="mt-0.5 text-xs text-[#b5c2b9]">Името и настройките ви ще ви следват на всяко устройство.</p>
                    </div>
                    <button type="button" aria-label="Затвори" onClick={onClose}
                        className="-mr-2 -mt-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-xl text-[#b5c2b9] hover:bg-white/10">×</button>
                </div>
                <form noValidate onSubmit={event => void submit(event)} className="space-y-3">
                    <label className="block text-sm text-[#b5c2b9]">Имейл
                        <input ref={emailInput} type="email" inputMode="email" autoComplete="email" value={email}
                            onChange={event => setEmail(event.target.value)} className={input} />
                    </label>
                    <label className="block text-sm text-[#b5c2b9]">Парола
                        <input type="password" autoComplete={mode === "signIn" ? "current-password" : "new-password"} value={password}
                            onChange={event => setPassword(event.target.value)} className={input} />
                        {mode === "signUp" && <span className="mt-1 block text-xs">Поне {minPasswordLength} знака.</span>}
                    </label>
                    {mode === "signUp" && <label className="block text-sm text-[#b5c2b9]">Име в играта
                        <input maxLength={24} autoComplete="nickname" value={name} onChange={event => setName(event.target.value)} className={input} />
                    </label>}
                    {mode === "signUp" && <p className="text-xs leading-5 text-[#b5c2b9]">
                        Създавайки профил, приемате <a href="#/terms" onClick={onClose} className="text-[#e5be78] underline underline-offset-2">Условията за ползване</a> и <a href="#/privacy" onClick={onClose} className="text-[#e5be78] underline underline-offset-2">Политиката за поверителност</a>.
                    </p>}
                    {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
                    <button type="submit" disabled={busy}
                        className="min-h-11 w-full cursor-pointer rounded-xl bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-wait disabled:opacity-60">
                        {busy ? "Момент…" : mode === "signIn" ? "Влез" : "Създай профил"}
                    </button>
                </form>
                <p className="mt-4 text-center text-sm text-[#b5c2b9]">
                    {mode === "signIn" ? "Нямате профил? " : "Вече имате профил? "}
                    <button type="button" onClick={() => switchMode(mode === "signIn" ? "signUp" : "signIn")}
                        className="cursor-pointer font-semibold text-[#e5be78] underline-offset-4 hover:underline">
                        {mode === "signIn" ? "Регистрирайте се" : "Влезте"}
                    </button>
                </p>
                <button type="button" onClick={onClose} className="mx-auto mt-2 block cursor-pointer text-sm text-[#b5c2b9] underline-offset-4 hover:text-[#f6f4eb] hover:underline">
                    Продължи като гост
                </button>
            </section>
        </div>
    );
}
