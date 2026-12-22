import { useEffect, useRef, useState } from "react";
import { useLatest } from "../hooks/useLatest";
import type { ReactNode } from "react";
import FriendsPanel from "./FriendsPanel";
import RoomBrowser from "./RoomBrowser";
import { NewRoomVisibility } from "./RoomListing";
import type { PublicRoom } from "../services/publicRooms";
import type { GameSection } from "../services/siteNav";
import { labels } from "../services/uiText";
import { Spinner } from "./ui/Loading";
import { panel, primaryButton, secondaryButton, textField } from "./ui/styles";

/**
 * The lobby every game shares. A side column holds the name, quick game (Belote and Santase), create and join by code,
 * then the friends panel; the main area lists the game's public tables. On phones the two stack, the controls first.
 * Buttons stay enabled without a name and say what is missing instead.
 */
export default function GameEntry({ game, title, rulesHref, name, onName, invitedCode, publicRooms, disabled, busy, onQuickMatch, onCreate, onJoin, onWatch, createRequest = 0 }: {
    game: GameSection;
    title: ReactNode;
    /** Left out while a game has no rules page yet. */
    rulesHref?: string;
    name: string;
    onName: (name: string) => void;
    invitedCode: string | null;
    publicRooms: PublicRoom[] | null;
    disabled: boolean;
    busy: boolean;
    onQuickMatch?: () => void;
    onCreate: (listing: { isPublic: boolean; name: string }) => void;
    onJoin: (code: string) => void;
    onWatch: (code: string) => void;
    /** Bumped by the topbar's create button or a "?create" link: runs the create flow once connected. */
    createRequest?: number;
}) {
    const [code, setCode] = useState(invitedCode ?? "");
    const [createPublic, setCreatePublic] = useState(false);
    const [roomName, setRoomName] = useState("");
    const [missing, setMissing] = useState<"name" | "code" | null>(null);
    const nameInput = useRef<HTMLInputElement>(null);
    const codeInput = useRef<HTMLInputElement>(null);
    const hasName = !!name.trim();
    const validCode = (value: string) => /^[A-Z0-9]{6}$/.test(value);

    const withName = (action: () => void) => {
        if (hasName) { setMissing(null); action(); return; }
        setMissing("name");
        nameInput.current?.focus();
    };
    const withCode = (listed: string | undefined, action: (code: string) => void) => {
        const target = (listed ?? code).trim().toUpperCase();
        if (validCode(target)) { setMissing(null); action(target); return; }
        setMissing("code");
        codeInput.current?.focus();
    };
    const join = (listed?: string) => withName(() => withCode(listed, onJoin));
    const createButton = useRef<HTMLButtonElement>(null);
    const create = useLatest(() => withName(() => onCreate({ isPublic: createPublic, name: roomName })));
    const handledCreate = useRef(0);
    useEffect(() => {
        if (!createRequest || createRequest === handledCreate.current || disabled) return;
        handledCreate.current = createRequest;
        createButton.current?.scrollIntoView({ block: "center" });
        create.current();
    }, [createRequest, disabled, create]);
    const watch = (listed?: string) => withCode(listed, onWatch);

    return <section className="mx-auto max-w-md py-6 sm:py-8 lg:max-w-none lg:py-7">
        <div className="grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="grid gap-4">
        <div className="flex items-baseline justify-between gap-3 px-1 lg:-mb-1">
            <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
            {rulesHref && <a href={rulesHref} className="inline-flex min-h-11 items-center text-sm text-soft underline decoration-line underline-offset-4 transition hover:text-gold-400 hover:decoration-gold-500">
                {labels.rules}
            </a>}
        </div>
        <div className={`${panel} p-4 shadow-2xl shadow-black/20 sm:p-6 lg:border-white/[0.08] lg:bg-[#111d19]/90 lg:p-4 lg:shadow-none`}>
            {invitedCode && <p className="mb-4 rounded-lg border border-gold-500/30 bg-gold-500/10 px-3 py-2.5 text-sm text-gold-400">
                Покана за стая <span className="font-mono font-bold tracking-widest">{invitedCode}</span>
            </p>}

            <label htmlFor="display-name" className="mb-1.5 block text-sm font-medium text-ink">{labels.name}</label>
            <input id="display-name" ref={nameInput} autoFocus={!!invitedCode} maxLength={24} value={name} autoComplete="nickname"
                aria-invalid={missing === "name"} aria-describedby="display-name-hint"
                onChange={event => { onName(event.target.value); if (missing === "name") setMissing(null); }}
                placeholder="Как да те виждат на масата" className={`${textField} aria-invalid:border-red-400`} />
            <p id="display-name-hint" className={`mt-1.5 min-h-4 text-xs lg:empty:hidden ${missing === "name" ? "text-red-300" : "text-muted"}`}>
                {missing === "name" ? labels.needName : hasName ? "" : "Нужно за игра. Гледането става и без име."}
            </p>

            <div className="mt-3 grid gap-2.5">
                {onQuickMatch && <button type="button" disabled={disabled} onClick={() => withName(onQuickMatch)}
                    className={`${primaryButton} inline-flex items-center justify-center gap-2 lg:py-2.5`}>
                    {busy ? <Spinner label="Изчакайте" /> : <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="currentColor"><path d="M11.5 1.5 4 11h5l-1 7.5L16 9h-5Z" /></svg>}
                    {labels.quickGame}
                </button>}
                <button ref={createButton} type="button" disabled={disabled} onClick={() => create.current()}
                    className={`${onQuickMatch ? secondaryButton : primaryButton} lg:py-2.5`}>
                    {labels.createRoom}
                </button>
            </div>
            <NewRoomVisibility isPublic={createPublic} name={roomName} onToggle={setCreatePublic} onName={setRoomName} />

            <div className="my-5 h-px bg-felt-700 lg:my-4 lg:bg-white/[0.08]" />

            <label htmlFor="room-code" className="mb-1.5 block text-sm font-medium text-ink">Влез с код</label>
            <div className="flex gap-2">
                <input id="room-code" ref={codeInput} maxLength={6} value={code} inputMode="text" autoCapitalize="characters" spellCheck={false}
                    aria-invalid={missing === "code"} aria-describedby="room-code-hint"
                    onChange={event => { setCode(event.target.value.toUpperCase()); if (missing === "code") setMissing(null); }}
                    onKeyDown={event => { if (event.key === "Enter") join(); }}
                    placeholder="ABC123" className={`${textField} min-w-0 flex-1 font-mono uppercase tracking-[0.2em] aria-invalid:border-red-400`} />
                <button type="button" disabled={disabled} onClick={() => join()} className={`${secondaryButton} shrink-0 px-5 lg:py-2.5`}>{labels.join}</button>
            </div>
            <div className="mt-1 flex min-h-11 items-center justify-between gap-3">
                <p id="room-code-hint" className={`text-xs ${missing === "code" ? "text-red-300" : "text-muted"}`}>
                    {missing === "code" ? labels.needCode : ""}
                </p>
                <button type="button" disabled={disabled} onClick={() => watch()}
                    className="min-h-11 shrink-0 cursor-pointer rounded-lg px-2 text-sm font-medium text-soft underline decoration-line underline-offset-4 transition hover:text-gold-400 disabled:cursor-not-allowed disabled:opacity-50">
                    Наблюдавай с код
                </button>
            </div>
        </div>
        <FriendsPanel className="hidden lg:block" />
        </div>
        <RoomBrowser game={game} rooms={publicRooms} busy={disabled} onJoin={code => join(code)} onWatch={code => watch(code)} onCreate={() => create.current()} />
        <FriendsPanel className="lg:hidden" />
        </div>
    </section>;
}
