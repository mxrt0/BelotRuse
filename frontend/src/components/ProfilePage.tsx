import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { changePassword, removePhoto, saveDisplayName, signOut, uploadPhoto, useAccount } from "../services/account";
import { minPasswordLength } from "../services/accountText";
import { defaultLook } from "../services/appearance";
import { preparePhoto } from "../services/photo";
import type { PreparedPhoto } from "../services/photo";
import { useSettings } from "../services/settings";
import AccountDialog from "./AccountDialog";
import PlayerAvatar from "./PlayerAvatar";

const input = "mt-1.5 min-h-11 w-full rounded-lg border border-[#466052] bg-[#0b1812] px-3 text-[#f6f4eb] outline-none transition focus:border-[#e5be78]";
const primary = "min-h-11 cursor-pointer rounded-xl bg-[#e5be78] px-4 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-default disabled:opacity-50";
const secondary = "min-h-11 cursor-pointer rounded-xl border border-[#e5be78]/50 px-4 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10 disabled:cursor-default disabled:opacity-50";

type Notice = { tone: "ok" | "error"; text: string } | null;

function Message({ notice }: { notice: Notice }) {
    if (!notice) return null;
    return <p role={notice.tone === "error" ? "alert" : "status"}
        className={`mt-3 rounded-lg border px-3 py-2 text-sm ${notice.tone === "error" ? "border-red-400/30 bg-red-950/50 text-red-200" : "border-emerald-400/30 bg-emerald-950/40 text-emerald-200"}`}>
        {notice.text}
    </p>;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
    return (
        <section className="rounded-2xl border border-[#29463b] bg-[#11201b]/80 p-5">
            <h2 className="text-base font-semibold">{title}</h2>
            {hint && <p className="mt-0.5 text-xs text-[#b5c2b9]">{hint}</p>}
            <div className="mt-4">{children}</div>
        </section>
    );
}

function PhotoSection() {
    const account = useAccount();
    const settings = useSettings();
    const [pending, setPending] = useState<PreparedPhoto | null>(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<Notice>(null);
    const fileInput = useRef<HTMLInputElement>(null);

    async function choose(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setNotice(null);
        try {
            setPending(await preparePhoto(file));
        } catch (failure) {
            setNotice({ tone: "error", text: failure instanceof Error ? failure.message : "Снимката не може да се отвори." });
        }
    }

    async function save() {
        if (!pending) return;
        setBusy(true);
        const error = await uploadPhoto(pending.blob);
        setBusy(false);
        if (error) { setNotice({ tone: "error", text: error }); return; }
        setPending(null);
        setNotice({ tone: "ok", text: "Снимката е запазена. Ще се вижда в следващата стая, в която влезете." });
    }

    async function remove() {
        setBusy(true);
        const error = await removePhoto();
        setBusy(false);
        setNotice(error ? { tone: "error", text: error } : { tone: "ok", text: "Снимката е премахната." });
    }

    return (
        <Section title="Снимка" hint="Показва се на мястото ви на масата, вместо животинката. Виждат я всички играчи в стаята.">
            <div className="flex items-center gap-4">
                <div className="size-24 shrink-0 overflow-hidden rounded-2xl">
                    {pending
                        ? <img src={pending.preview} alt="Новата снимка" className="h-full w-full object-cover" />
                        : <PlayerAvatar avatar={settings.avatar ?? defaultLook.avatar} color={settings.color ?? defaultLook.color} photo={account.photo} className="rounded-2xl" />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {pending ? <>
                        <button type="button" disabled={busy} onClick={() => void save()} className={primary}>{busy ? "Запазване…" : "Запази снимката"}</button>
                        <button type="button" disabled={busy} onClick={() => setPending(null)} className={secondary}>Отказ</button>
                    </> : <>
                        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={primary}>
                            {account.photo ? "Смени снимката" : "Качи снимка"}
                        </button>
                        {account.photo && <button type="button" disabled={busy} onClick={() => void remove()} className={secondary}>Премахни снимката</button>}
                    </>}
                </div>
            </div>
            {pending && <p className="mt-3 text-xs text-[#b5c2b9]">Снимката се изрязва в квадрат от средата.</p>}
            <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={event => void choose(event)} />
            <Message notice={notice} />
        </Section>
    );
}

function NameSection() {
    const account = useAccount();
    const [name, setName] = useState(account.displayName);
    const [notice, setNotice] = useState<Notice>(null);
    const [busy, setBusy] = useState(false);
    const trimmed = name.trim();

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!trimmed) { setNotice({ tone: "error", text: "Въведете име." }); return; }
        setBusy(true);
        const ok = await saveDisplayName(trimmed);
        setBusy(false);
        setNotice(ok ? { tone: "ok", text: "Името е запазено." } : { tone: "error", text: "Името не можа да се запази. Опитайте отново." });
    }

    return (
        <Section title="Име в играта" hint="Попълва се, когато създавате или влизате в стая.">
            <form onSubmit={event => void submit(event)} className="flex gap-2">
                <input aria-label="Име в играта" maxLength={24} autoComplete="nickname" value={name}
                    onChange={event => { setName(event.target.value); setNotice(null); }} className={`${input} mt-0 min-w-0 flex-1`} />
                <button type="submit" disabled={busy || !trimmed || trimmed === account.displayName} className={primary}>Запази</button>
            </form>
            <Message notice={notice} />
        </Section>
    );
}

function PasswordSection() {
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [repeat, setRepeat] = useState("");
    const [notice, setNotice] = useState<Notice>(null);
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!current) { setNotice({ tone: "error", text: "Въведете сегашната парола." }); return; }
        if (next.length < minPasswordLength) { setNotice({ tone: "error", text: `Новата парола трябва да е поне ${minPasswordLength} знака.` }); return; }
        if (next !== repeat) { setNotice({ tone: "error", text: "Новите пароли не съвпадат." }); return; }
        setBusy(true);
        const error = await changePassword(current, next);
        setBusy(false);
        if (error) { setNotice({ tone: "error", text: error }); return; }
        setCurrent(""); setNext(""); setRepeat("");
        setNotice({ tone: "ok", text: "Паролата е сменена." });
    }

    return (
        <Section title="Парола">
            <form noValidate onSubmit={event => void submit(event)} className="space-y-3">
                <label className="block text-sm text-[#b5c2b9]">Сегашна парола
                    <input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} className={input} />
                </label>
                <label className="block text-sm text-[#b5c2b9]">Нова парола
                    <input type="password" autoComplete="new-password" value={next} onChange={event => setNext(event.target.value)} className={input} />
                    <span className="mt-1 block text-xs">Поне {minPasswordLength} знака.</span>
                </label>
                <label className="block text-sm text-[#b5c2b9]">Повторете новата парола
                    <input type="password" autoComplete="new-password" value={repeat} onChange={event => setRepeat(event.target.value)} className={input} />
                </label>
                <button type="submit" disabled={busy} className={`${primary} w-full`}>{busy ? "Момент…" : "Смени паролата"}</button>
            </form>
            <Message notice={notice} />
        </Section>
    );
}

export default function ProfilePage({ onBack }: { onBack: () => void }) {
    const account = useAccount();
    const [dialog, setDialog] = useState(false);

    useEffect(() => { window.scrollTo(0, 0); }, []);

    return (
        <main lang="bg" className="min-h-dvh bg-[#0b1413] px-4 pb-10 text-[#f6f4eb] sm:px-7">
            <div className="mx-auto max-w-lg">
                <header className="relative flex h-16 items-center justify-center border-b border-[#29463b]">
                    <button type="button" onClick={onBack} aria-label="Назад"
                        className="absolute left-0 grid size-11 cursor-pointer place-items-center rounded-full text-2xl text-[#e5be78] hover:bg-white/5">←</button>
                    <span className="text-xl font-bold">Belot<span className="text-[#e5be78]">Ruse</span></span>
                </header>
                <h1 className="mb-6 mt-7 text-3xl font-semibold">Профил</h1>

                {account.status === "loading" && <p className="text-sm text-[#b5c2b9]">Зареждане…</p>}
                {account.status === "off" && <p className="text-sm text-[#b5c2b9]">Профилите не са включени на този сайт. Можете да играете като гост.</p>}
                {account.status === "guest" && <div className="rounded-2xl border border-[#29463b] bg-[#11201b]/80 p-5">
                    <p className="text-sm text-[#d6e0d9]">Влезте в профила си, за да смените снимката, името или паролата.</p>
                    <button type="button" onClick={() => setDialog(true)} className={`${primary} mt-4 w-full`}>Вход</button>
                    {dialog && <AccountDialog onClose={() => setDialog(false)} />}
                </div>}
                {account.status === "signedIn" && <div className="space-y-4">
                    <PhotoSection />
                    <NameSection />
                    <PasswordSection />
                    <div className="flex items-center justify-between gap-3 px-1 pt-2">
                        <p className="min-w-0 truncate text-sm text-[#b5c2b9]">{account.email}</p>
                        <button type="button" onClick={() => { void signOut(); onBack(); }} className={secondary}>Изход</button>
                    </div>
                </div>}
            </div>
        </main>
    );
}
