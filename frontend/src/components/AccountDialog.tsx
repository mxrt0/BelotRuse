import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { devSignIn, resendConfirmation, sendPasswordReset, signIn, signInWithGoogle, signUp, useAccount } from "../services/account";
import { devNameMax, minPasswordLength, validEmail } from "../services/accountText";
import { useLatest } from "../hooks/useLatest";
import DialogOverlay from "./ui/DialogOverlay";

export type AccountDialogMode = "signIn" | "signUp" | "forgot";
/** "confirm" follows a sign-up, or a sign-in before the emailed link was opened. */
type Mode = AccountDialogMode | "confirm";

const input = "mt-1.5 min-h-11 w-full rounded-lg border border-[#466052] bg-[#0b1812] px-3 text-[#f6f4eb] outline-none transition focus:border-[#e5be78]";
const link = "cursor-pointer font-semibold text-[#e5be78] underline-offset-4 hover:underline";

const titles: Record<Mode, string> = { signIn: "Вход в профила", signUp: "Нов профил", forgot: "Забравена парола", confirm: "Потвърди имейла си" };
const subtitles: Record<Mode, string> = {
    signIn: "Името и настройките ти ще те следват на всяко устройство.",
    signUp: "Името и настройките ти ще те следват на всяко устройство.",
    forgot: "Ще ти изпратим линк, с който да зададеш нова парола.",
    confirm: "Остава една стъпка, за да влезеш в профила си."
};

function GoogleMark() {
    return (
        <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5 shrink-0">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
    );
}

// Sign-in / sign-up / forgotten-password form. It opens only when the player asks; guests can always close it.
export default function AccountDialog(props: { initialMode?: Mode; onClose: () => void }) {
    return useAccount().dev ? <TestSignIn onClose={props.onClose} /> : <RealAccountDialog {...props} />;
}

/** Test accounts (development and CI): a name is the whole account. Never shown with real accounts. */
function TestSignIn({ onClose }: { onClose: () => void }) {
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        const result = await devSignIn(name);
        setBusy(false);
        if (result.ok) onClose();
        else setError(result.error);
    }
    return (
        <DialogOverlay onClose={onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="test-account-title"
                className="score-sheet-enter relative max-h-dvh w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-2xl border border-amber-400/40 bg-[#11201b] p-5 text-[#f6f4eb] shadow-2xl sm:rounded-2xl sm:p-6">
                <h2 id="test-account-title" className="text-lg font-semibold">Тестов вход</h2>
                <p className="mt-0.5 text-xs leading-5 text-amber-200/90">Сървърът е с тестови профили: името е целият профил, без парола, и всичко изчезва при рестарт.</p>
                <form onSubmit={event => void submit(event)} className="mt-4 space-y-3">
                    <label className="block text-sm text-[#b5c2b9]">Име
                        <input autoFocus value={name} maxLength={devNameMax} onChange={event => setName(event.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#3d5d50] bg-[#0b1713] px-3 py-2.5 text-[#f6f4eb] outline-none focus:border-[#e5be78]" />
                    </label>
                    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
                    <button type="submit" disabled={busy || !name.trim()}
                        className="min-h-11 w-full cursor-pointer rounded-lg bg-[#e5be78] font-semibold text-[#17241d] disabled:opacity-60">Влез</button>
                </form>
            </section>
        </DialogOverlay>
    );
}

function RealAccountDialog({ initialMode = "signIn", onClose }: { initialMode?: Mode; onClose: () => void }) {
    const account = useAccount();
    const [mode, setMode] = useState<Mode>(initialMode);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const emailInput = useRef<HTMLInputElement>(null);
    // Focus the email field once, when the dialog opens; useLatest keeps later renders from re-running this.
    const close = useLatest(onClose);

    useEffect(() => {
        emailInput.current?.focus();
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [close]);

    function switchMode(next: Mode) {
        setMode(next);
        setError(null);
        setSent(false);
        setTimeout(() => emailInput.current?.focus(), 0);
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!validEmail(email)) { setError("Въведи валиден имейл."); return; }
        if (mode === "forgot") {
            setBusy(true);
            setError(null);
            const result = await sendPasswordReset(email);
            setBusy(false);
            if (result.ok) setSent(true);
            else setError(result.error);
            return;
        }
        if (mode === "signUp" && password.length < minPasswordLength) { setError(`Паролата трябва да е поне ${minPasswordLength} знака.`); return; }
        if (mode === "signUp" && !name.trim()) { setError("Въведи име."); return; }
        if (!password) { setError("Въведи парола."); return; }
        setBusy(true);
        setError(null);
        const result = mode === "signIn" ? await signIn(email, password) : await signUp(email, password, name);
        setBusy(false);
        if (result.ok === "confirm") switchMode("confirm");
        else if (result.ok) onClose();
        else setError(result.error);
    }

    async function resend() {
        setBusy(true);
        setError(null);
        setSent(false);
        const result = await resendConfirmation(email);
        setBusy(false);
        if (result.ok) setSent(true);
        else setError(result.error);
    }

    async function google() {
        setBusy(true);
        setError(null);
        // On success the page leaves for Google, so the button stays busy.
        const result = await signInWithGoogle();
        if (!result.ok) { setBusy(false); setError(result.error); }
    }

    return (
        <DialogOverlay onClose={onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="account-title"
                className="score-sheet-enter relative max-h-dvh w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-2xl border border-[#29463b] bg-[#11201b] p-5 text-[#f6f4eb] shadow-2xl sm:rounded-2xl sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="account-title" className="text-lg font-semibold">{titles[mode]}</h2>
                        <p className="mt-0.5 text-xs text-[#b5c2b9]">{subtitles[mode]}</p>
                    </div>
                    <button type="button" aria-label="Затвори" onClick={onClose}
                        className="-mr-2 -mt-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-xl text-[#b5c2b9] hover:bg-white/10">×</button>
                </div>

                {(mode === "signIn" || mode === "signUp") && account.google && <>
                    <button type="button" disabled={busy} onClick={() => void google()}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-[#466052] bg-[#f6f4eb] px-4 text-sm font-semibold text-[#1f2a24] transition hover:bg-white disabled:cursor-wait disabled:opacity-60">
                        <GoogleMark />Продължи с Google
                    </button>
                    <div className="my-4 flex items-center gap-3 text-xs text-[#8fa197]" aria-hidden="true">
                        <span className="h-px flex-1 bg-[#29463b]" />или с имейл<span className="h-px flex-1 bg-[#29463b]" />
                    </div>
                </>}

                {mode === "confirm" ? <div className="space-y-3">
                    <p role="status" className="rounded-lg border border-[#e5be78]/30 bg-[#e5be78]/[0.08] px-3 py-3 text-sm leading-6 text-[#f6f4eb]">
                        Изпратихме линк на <strong className="break-words font-semibold">{email.trim()}</strong>. Отвори го, за да потвърдиш профила си.
                    </p>
                    <p className="text-xs leading-5 text-[#b5c2b9]">Не виждаш имейла? Провери папката за спам. Ако вече имаш потвърден профил с този имейл, нов линк няма да дойде: просто влез.</p>
                    {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
                    {sent && <p role="status" className="text-sm text-[#e5be78]">Изпратихме линка отново.</p>}
                    <button type="button" disabled={busy} onClick={() => void resend()}
                        className="min-h-11 w-full cursor-pointer rounded-xl border border-[#e5be78]/45 px-4 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10 disabled:cursor-wait disabled:opacity-60">
                        {busy ? "Момент…" : "Изпрати линка отново"}
                    </button>
                </div> : mode === "forgot" && sent ? <div role="status" className="space-y-3">
                    <p className="rounded-lg border border-[#e5be78]/30 bg-[#e5be78]/[0.08] px-3 py-3 text-sm leading-6 text-[#f6f4eb]">
                        Ако <strong className="font-semibold">{email.trim()}</strong> има профил, ще получиш имейл с линк. Отвори го в този браузър, за да зададеш нова парола.
                    </p>
                    <p className="text-xs text-[#b5c2b9]">Не виждаш имейла? Провери папката за спам.</p>
                </div> : <form noValidate onSubmit={event => void submit(event)} className="space-y-3">
                    <label className="block text-sm text-[#b5c2b9]">Имейл
                        <input ref={emailInput} type="email" inputMode="email" autoComplete="email" value={email}
                            onChange={event => setEmail(event.target.value)} className={input} />
                    </label>
                    {mode !== "forgot" && <label className="block text-sm text-[#b5c2b9]">
                        <span className="flex items-baseline justify-between gap-3">Парола
                            {mode === "signIn" && <button type="button" onClick={() => switchMode("forgot")} className={`${link} text-xs font-medium`}>Забравена парола?</button>}
                        </span>
                        <input type="password" autoComplete={mode === "signIn" ? "current-password" : "new-password"} value={password}
                            onChange={event => setPassword(event.target.value)} className={input} />
                        {mode === "signUp" && <span className="mt-1 block text-xs">Поне {minPasswordLength} знака.</span>}
                    </label>}
                    {mode === "signUp" && <label className="block text-sm text-[#b5c2b9]">Име в играта
                        <input maxLength={24} autoComplete="nickname" value={name} onChange={event => setName(event.target.value)} className={input} />
                    </label>}
                    {mode === "signUp" && <p className="text-xs leading-5 text-[#b5c2b9]">
                        Създавайки профил, приемаш <a href="#/terms" onClick={onClose} className="text-[#e5be78] underline underline-offset-2">Условията за ползване</a> и <a href="#/privacy" onClick={onClose} className="text-[#e5be78] underline underline-offset-2">Политиката за поверителност</a>.
                    </p>}
                    {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</p>}
                    <button type="submit" disabled={busy}
                        className="min-h-11 w-full cursor-pointer rounded-xl bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-wait disabled:opacity-60">
                        {busy ? "Момент…" : mode === "signIn" ? "Влез" : mode === "signUp" ? "Създай профил" : "Изпрати линк"}
                    </button>
                </form>}

                <p className="mt-4 text-center text-sm text-[#b5c2b9]">
                    {mode === "forgot" || mode === "confirm" ? <button type="button" onClick={() => switchMode("signIn")} className={link}>Назад към вход</button> : <>
                        {mode === "signIn" ? "Нямаш профил? " : "Вече имаш профил? "}
                        <button type="button" onClick={() => switchMode(mode === "signIn" ? "signUp" : "signIn")} className={link}>
                            {mode === "signIn" ? "Регистрирай се" : "Влез"}
                        </button>
                    </>}
                </p>
                {(mode === "signIn" || mode === "signUp") && <button type="button" onClick={onClose} className="mx-auto mt-2 block cursor-pointer text-sm text-[#b5c2b9] underline-offset-4 hover:text-[#f6f4eb] hover:underline">
                    Продължи като гост
                </button>}
            </section>
        </DialogOverlay>
    );
}
