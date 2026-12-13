import { useCallback, useEffect, useRef, useState } from "react";
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import type { PokerSession, PokerSnapshot } from "./types/poker";
import { loadPokerSession, savePokerSession } from "./services/pokerSession";
import { retryDelay } from "./services/connection";
import AccountButton from "./components/AccountButton";
import { saveDisplayName, showPhotoOnSeat, useAccount } from "./services/account";
import PokerTable from "./components/poker/PokerTable";
import { pokerErrorText } from "./services/pokerText";
import SettingsMenu from "./components/SettingsMenu";
import PublicRooms from "./components/PublicRooms";
import VariantInfo from "./components/poker/VariantInfo";
import RoomListing, { NewRoomVisibility } from "./components/RoomListing";
import { usePublicRooms } from "./services/usePublicRooms";
import { playPokerSounds, pokerSoundEvents } from "./services/pokerSounds";
import { startTitleAlert, unlockAudio } from "./services/sound";

const api = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const button = "min-h-11 cursor-pointer rounded-lg bg-[#e5be78] px-4 py-2.5 font-semibold text-[#17241d] transition hover:bg-[#f5d99c] disabled:cursor-default disabled:opacity-40";
const input = "mt-2 block w-full rounded-lg border border-[#466052] bg-[#0e1e17] px-3 py-2.5 text-[#f6f4eb]";

function errorMessage(error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    return text.split("HubException:").at(-1)?.trim() ?? "Нещо се обърка.";
}

export default function PokerApp({ onHome }: { onHome: () => void }) {
    const connection = useRef<HubConnection | null>(null);
    const credentials = useRef(loadPokerSession());
    const version = useRef(-1);
    const [state, setState] = useState<PokerSnapshot | null>(null);
    const [connected, setConnected] = useState(false);
    const [restoring, setRestoring] = useState(() => !!loadPokerSession());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [name, setName] = useState("");
    const account = useAccount();
    // Signed-in players start with their saved name; whatever they type afterwards wins.
    const [accountName, setAccountName] = useState("");
    if (account.displayName !== accountName) {
        setAccountName(account.displayName);
        if (account.displayName && !name.trim()) setName(account.displayName);
    }
    const [code, setCode] = useState("");
    const [copied, setCopied] = useState(0);
    const [settings, setSettings] = useState({ chips: "2000", blind: "25" });
    const [settingsVersion, setSettingsVersion] = useState("");
    const [createPublic, setCreatePublic] = useState(false);
    const [createName, setCreateName] = useState("");

    const lobbySettings = state?.phase === "Lobby" ? `${state.startingChips}:${state.smallBlind}` : "";
    if (lobbySettings && lobbySettings !== settingsVersion) {
        setSettingsVersion(lobbySettings);
        setSettings({ chips: String(state!.startingChips), blind: String(state!.smallBlind) });
    }
    // Table sounds come from comparing each snapshot with the one before it.
    const heard = useRef<PokerSnapshot | null>(null);
    useEffect(() => {
        if (!state) { heard.current = null; return; }
        playPokerSounds(pokerSoundEvents(heard.current, state));
        heard.current = state;
    }, [state]);
    const yourTurn = !!state && state.actorSeat === state.yourSeat && state.phase !== "Results" && state.phase !== "Complete" && state.phase !== "Lobby";
    useEffect(() => yourTurn ? startTitleAlert() : undefined, [yourTurn]);
    useEffect(() => {
        document.addEventListener("pointerdown", unlockAudio);
        document.addEventListener("keydown", unlockAudio);
        return () => {
            document.removeEventListener("pointerdown", unlockAudio);
            document.removeEventListener("keydown", unlockAudio);
        };
    }, []);

    useEffect(() => {
        if (!copied) return;
        const timer = window.setTimeout(() => setCopied(0), 1600);
        return () => window.clearTimeout(timer);
    }, [copied]);

    useEffect(() => {
        let disposed = false;
        let retry: number | undefined;
        let attempts = 0;
        const hub = new HubConnectionBuilder().withUrl(`${api}/hubs/poker`).configureLogging(LogLevel.Warning).build();
        connection.current = hub;
        function accept(snapshot: PokerSnapshot) {
            if (disposed || snapshot.code !== credentials.current?.code || snapshot.version < version.current) return;
            version.current = snapshot.version;
            setState(snapshot);
        }
        hub.on("PokerChanged", accept);
        const refreshOnReturn = () => {
            if (document.visibilityState === "visible" && hub.state === HubConnectionState.Connected && credentials.current)
                void hub.invoke<PokerSnapshot>("SyncRoom").then(accept).catch(() => { /* Reconnection handles a closed transport. */ });
        };
        document.addEventListener("visibilitychange", refreshOnReturn);
        function schedule() {
            if (disposed) return;
            window.clearTimeout(retry);
            retry = window.setTimeout(() => void start(), retryDelay(attempts++));
        }
        async function start() {
            try {
                if (disposed) return;
                if (hub.state === HubConnectionState.Disconnected) await hub.start();
                if (disposed) { await hub.stop(); return; }
                const saved = credentials.current;
                if (saved) {
                    try {
                        if (saved.spectator) accept(await hub.invoke<PokerSnapshot>("Spectate", saved.code));
                        else {
                            const restored = await hub.invoke<PokerSession>("RejoinRoom", saved.code, saved.token);
                            accept(restored.snapshot);
                            showPhotoOnSeat(hub);
                        }
                    } catch (failure) {
                        if (/Poker room not found|Invalid poker session/.test(errorMessage(failure))) {
                            credentials.current = null;
                            savePokerSession(null);
                            version.current = -1;
                            setState(null);
                            setRestoring(false);
                            setError(pokerErrorText(errorMessage(failure)));
                        } else throw failure;
                    }
                }
                attempts = 0;
                setRestoring(false);
                setConnected(true);
            } catch {
                if (disposed) return;
                setConnected(false);
                if (hub.state === HubConnectionState.Connected) await hub.stop();
                schedule();
            }
        }
        hub.onclose(() => { if (!disposed) { setConnected(false); schedule(); } });
        void start();
        return () => {
            disposed = true;
            document.removeEventListener("visibilitychange", refreshOnReturn);
            window.clearTimeout(retry);
            if (connection.current === hub) connection.current = null;
            void hub.stop();
        };
    }, []);

    async function run(action: () => Promise<void>) {
        if (!connected || busy) return;
        setBusy(true);
        setError(null);
        try { await action(); }
        catch (failure) { setError(pokerErrorText(errorMessage(failure))); }
        finally { setBusy(false); }
    }
    async function enter(method: "CreateRoom" | "JoinRoom", listedCode?: string) {
        if (!name.trim()) { setError("Въведете име."); return; }
        await run(async () => {
            const session = method === "CreateRoom"
                ? await connection.current!.invoke<PokerSession>(method, name.trim())
                : await connection.current!.invoke<PokerSession>(method, (listedCode ?? code).trim().toUpperCase(), name.trim());
            void saveDisplayName(name);
            showPhotoOnSeat(connection.current);
            credentials.current = { code: session.snapshot.code, token: session.token };
            savePokerSession(credentials.current);
            version.current = session.snapshot.version;
            setState(session.snapshot);
            // Rooms are created private; list it straight away if the creator asked for a public room.
            if (method === "CreateRoom" && createPublic) {
                try { await connection.current!.invoke("SetListing", true, createName.trim() || null); }
                catch (failure) { setError(pokerErrorText(errorMessage(failure))); }
            }
            const latest = await connection.current!.invoke<PokerSnapshot>("SyncRoom");
            if (latest.version >= version.current) {
                version.current = latest.version;
                setState(latest);
            }
        });
    }
    async function watch(listedCode?: string) {
        const target = (listedCode ?? code).trim().toUpperCase();
        if (!target) { setError("Въведете код на стаята."); return; }
        await run(async () => {
            const snapshot = await connection.current!.invoke<PokerSnapshot>("Spectate", target);
            credentials.current = { code: snapshot.code, token: "", spectator: true };
            savePokerSession(credentials.current);
            version.current = snapshot.version;
            setState(snapshot);
        });
    }
    const getConnection = useCallback(() => connection.current, []);
    const publicRooms = usePublicRooms(getConnection, !state && !restoring && connected);
    const you = state?.players.find(player => player.seat === state.yourSeat);
    const host = you?.isHost;
    const disabled = busy || !connected;
    const savedPending = restoring && !state;
    async function copyCode() {
        try { await navigator.clipboard.writeText(state!.code); setCopied(value => value + 1); }
        catch { setError("Кодът не беше копиран. Копирайте го ръчно."); }
    }

    return (
        <main lang="bg" className="min-h-dvh bg-[#0b1413] px-3 pb-5 text-[#f6f4eb] sm:px-7">
            <div className="mx-auto max-w-6xl">
                <header className="relative flex h-16 items-center justify-center border-b border-[#29463b]">
                    {!state && !savedPending && <button type="button" onClick={onHome} aria-label="Всички игри"
                        className="absolute left-0 grid size-11 cursor-pointer place-items-center rounded-full text-2xl text-[#e5be78] hover:bg-white/5">←</button>}
                    <span className="text-xl font-bold">Belot<span className="text-[#e5be78]">Ruse</span></span>
                    {!state && !savedPending && <AccountButton className="absolute right-0" />}
                </header>
                {error && <div role="alert" className="my-3 flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                    {error}<button type="button" aria-label="Затвори" onClick={() => setError(null)} className="cursor-pointer px-2 text-xl">×</button>
                </div>}
                {!connected && <p role="status" className="py-2 text-center text-sm text-[#e5be78]">Свързване…</p>}
                {!state ? savedPending ? <p className="py-10 text-center text-sm text-[#b5c2b9]">Възстановяване на стаята…</p> : (
                    <section className="mx-auto max-w-sm py-8">
                        <h1 className="text-3xl font-semibold">Покер</h1>
                        <p className="mb-7 mt-1 text-sm text-[#b5c2b9]">Texas Hold’em с blinds или с вход</p>
                        <label className="block text-sm">Име<input maxLength={24} value={name} onChange={event => setName(event.target.value)} className={input} autoComplete="nickname" /></label>
                        <button type="button" disabled={disabled} onClick={() => void enter("CreateRoom")} className={`${button} mt-4 w-full`}>Създай стая</button>
                        <NewRoomVisibility isPublic={createPublic} name={createName} onToggle={setCreatePublic} onName={setCreateName} />
                        <div className="my-6 h-px bg-[#29463b]" />
                        <PublicRooms rooms={publicRooms} hasName={!!name.trim()} busy={disabled} onJoin={listed => void enter("JoinRoom", listed)}
                            onWatch={listed => void watch(listed)} />
                        <div className="my-6 h-px bg-[#29463b]" />
                        <label className="block text-sm">Код на стаята<input maxLength={6} value={code} onChange={event => setCode(event.target.value.toUpperCase())} className={`${input} font-mono uppercase tracking-widest`} /></label>
                        <div className="mt-4 flex gap-2">
                            <button type="button" disabled={disabled || code.length !== 6} onClick={() => void enter("JoinRoom")}
                                className={`${button} flex-1 border border-[#466052] bg-[#233b2e] text-[#f6f4eb] hover:bg-[#31503d]`}>Влез в стаята</button>
                            <button type="button" disabled={disabled || code.length !== 6} onClick={() => void watch()} title="Гледай играта, без да заемаш място"
                                className="min-h-11 cursor-pointer rounded-lg border border-[#466052] px-4 py-2.5 font-semibold text-[#d6e0d9] transition hover:border-[#e5be78]/60 hover:text-white disabled:cursor-default disabled:opacity-40">Гледай</button>
                        </div>
                        <a href="#/poker/rules" className="mt-8 block text-center text-sm text-[#b5c2b9] underline decoration-[#466052] underline-offset-4 transition hover:text-[#e5be78] hover:decoration-[#e5be78]">
                            Не си сигурен в правилата? Научи ги тук
                        </a>
                    </section>
                ) : <>
                    <nav aria-label="Покер стая" className="flex h-12 items-center justify-between">
                        <div className="flex items-center gap-2">
                            <button type="button" onClick={() => void copyCode()} aria-label={`Копирай кода ${state.code}`} className="cursor-pointer font-mono text-sm tracking-widest text-[#b5c2b9]">{state.code}</button>
                            {!!copied && <span key={copied} role="status" className="copy-feedback text-xs text-[#e5be78]">Копирано ✓</span>}
                            {state.isSpectator && <span className="rounded-full bg-[#e5be78]/15 px-2 py-0.5 text-xs font-semibold text-[#f5d99c]">Зрител</span>}
                            {!!state.spectatorCount && <span title={`Зрители: ${state.spectatorCount}`} aria-label={`Зрители: ${state.spectatorCount}`}
                                className="flex items-center gap-1 text-xs tabular-nums text-[#b5c2b9]">
                                <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" /><circle cx="10" cy="10" r="2.2" />
                                </svg>{state.spectatorCount}
                            </span>}
                            {host && state.phase !== "Lobby" && <button type="button" disabled={disabled}
                                onClick={() => void run(async () => { await connection.current!.invoke("SetListing", !state.isPublic, state.roomName); })}
                                aria-label={state.isPublic ? "Публична стая. Направи я частна" : "Частна стая. Направи я публична"}
                                title={state.isPublic ? "Публична: вижда се в списъка" : "Частна: само с код"}
                                className="grid size-9 cursor-pointer place-items-center rounded-lg text-sm hover:bg-white/5 disabled:opacity-40">
                                {state.isPublic ? "🌐" : "🔒"}
                            </button>}
                        </div>
                        <div className="flex items-center gap-1">
                        <SettingsMenu game="poker" />
                        <button type="button" disabled={disabled} aria-label={state.isSpectator ? "Спри да гледаш" : "Напусни стаята"}
                            title={state.isSpectator ? "Спри да гледаш" : "Напусни стаята"}
                            onClick={() => void run(async () => {
                                await connection.current!.invoke("LeaveRoom");
                                credentials.current = null;
                                savePokerSession(null);
                                version.current = -1;
                                setState(null);
                            })} className="grid size-11 cursor-pointer place-items-center rounded-lg text-red-300 hover:bg-red-950/50 disabled:opacity-40">
                            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg>
                        </button>
                        </div>
                    </nav>
                    {state.phase === "Lobby" ? (
                        <section className="mx-auto max-w-lg rounded-2xl border border-[#466052] bg-[#15251f] p-5 sm:p-7">
                            <div className="mb-5 flex items-center justify-between"><h1 className="text-2xl font-semibold">Покер</h1><span className="text-sm text-[#b5c2b9]">{state.players.length}/6</span></div>
                            <ul className={`${host ? "mb-3" : "mb-6"} grid gap-2`}>
                                {Array.from({ length: 6 }, (_, seat) => {
                                    const player = state.players.find(candidate => candidate.seat === seat);
                                    if (!player && !host) return null;
                                    return <li key={seat} className={`flex min-h-12 items-center justify-between gap-2 rounded-lg px-3 py-1.5 ${player ? "bg-[#0b1812]" : "border border-dashed border-[#29463b]"}`}>
                                        <span className={`truncate ${player ? "" : "text-sm text-[#b5c2b9]"}`}>{player?.name ?? "Свободно място"}</span>
                                        <span className="flex shrink-0 items-center gap-2 text-xs text-[#b5c2b9]">
                                            {player && (!player.connected ? "Офлайн" : player.isHost ? "Домакин" : player.seat === state.yourSeat ? "Вие" : player.isBot ? "Бот" : "")}
                                            {host && player && !player.connected && <button type="button" disabled={disabled}
                                                aria-label={`Премахни мястото на ${player.name}`}
                                                onClick={() => void run(async () => { await connection.current!.invoke("RemovePlayer", player.seat); })}
                                                className="grid size-9 cursor-pointer place-items-center rounded-lg text-xl text-red-300 hover:bg-red-950/50 disabled:opacity-40">×</button>}
                                            {host && (!player || player.isBot) && <button type="button" disabled={disabled}
                                                aria-label={player ? `Премахни ${player.name}` : `Добави бот на място ${seat + 1}`}
                                                onClick={() => void run(async () => { await connection.current!.invoke("SetBot", seat, !player); })}
                                                className="min-h-9 cursor-pointer rounded-lg px-2 text-xs font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10 disabled:opacity-40">
                                                {player ? "Махни бота" : "Добави бот"}
                                            </button>}
                                        </span>
                                    </li>;
                                })}
                            </ul>
                            {host && <p className="mb-3 text-center text-xs text-[#b5c2b9]">Ботове могат да заемат всяко свободно място.</p>}
                            {host && state.players.length < 6 && <button type="button" disabled={disabled}
                                onClick={() => void run(async () => { await connection.current!.invoke("FillWithBots"); })}
                                className="mb-6 min-h-11 w-full cursor-pointer rounded-xl border border-[#e5be78]/50 px-4 py-2 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10 disabled:opacity-40">
                                Запълни с ботове
                            </button>}
                            <div role="radiogroup" aria-label="Вариант" className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-[#466052] bg-[#0b1812] p-1">
                                {(["Holdem", "Ante"] as const).map(variant => (
                                    <button key={variant} type="button" role="radio" aria-checked={state.variant === variant} disabled={!host || disabled}
                                        onClick={() => { if (state.variant !== variant) void run(async () => { await connection.current!.invoke("SetVariant", variant); }); }}
                                        className={`min-h-10 rounded-lg text-sm font-semibold transition ${state.variant === variant ? "bg-[#e5be78] text-[#17241d]" : "text-[#d6e0d9] enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                                        {variant === "Holdem" ? "Texas Hold’em" : "Ante"}
                                    </button>
                                ))}
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <label className="text-sm text-[#b5c2b9]">Начални чипове
                                    <input type="number" min={100} max={1000000} disabled={!host || disabled}
                                        value={settings.chips} onChange={event => setSettings(value => ({ ...value, chips: event.target.value }))} className={input} />
                                </label>
                                <label className="text-sm text-[#b5c2b9]">{state.variant === "Ante" ? "Вход" : "Small blind"}
                                    <input type="number" min={1} max={Math.floor(Number(settings.chips) / 4)} disabled={!host || disabled}
                                        value={settings.blind} onChange={event => setSettings(value => ({ ...value, blind: event.target.value }))} className={input} />
                                </label>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#b5c2b9]">
                                <span>{state.variant === "Ante" ? `Вход ${state.smallBlind}` : `Blinds ${state.smallBlind} / ${state.bigBlind}`}</span>
                                <VariantInfo variant={state.variant} />
                            </div>
                            {host && <button type="button" disabled={disabled || !Number.isSafeInteger(Number(settings.chips)) || !Number.isSafeInteger(Number(settings.blind))}
                                onClick={() => void run(async () => { await connection.current!.invoke("Configure", Number(settings.chips), Number(settings.blind)); })}
                                className="mt-4 min-h-11 w-full cursor-pointer rounded-lg border border-[#e5be78]/50 px-4 py-2 text-sm text-[#e5be78] disabled:opacity-40">Запази настройките</button>}
                            {host ? <button type="button" disabled={disabled || state.players.length < 2 || state.players.some(player => !player.connected) ||
                                Number(settings.chips) !== state.startingChips || Number(settings.blind) !== state.smallBlind}
                                onClick={() => void run(async () => { await connection.current!.invoke("StartGame"); })} className={`${button} mt-3 w-full`}>Започни играта</button>
                                : <p className="mt-5 text-center text-sm text-[#b5c2b9]">{state.isSpectator ? "Гледате като зрител. Масата ще се покаже, щом играта започне." : "Изчакваме домакина"}</p>}
                            <RoomListing isPublic={state.isPublic} roomName={state.roomName} isHost={!!host} busy={disabled}
                                hostName={state.players.find(player => player.isHost)?.name ?? ""}
                                onChange={(isPublic, roomName) => void run(async () => { await connection.current!.invoke("SetListing", isPublic, roomName); })} />
                        </section>
                    ) : <PokerTable state={state} disabled={disabled}
                        onAct={(action, amount = 0) => run(async () => { await connection.current!.invoke("Act", action, amount); })}
                        onReturn={() => run(async () => { await connection.current!.invoke("ReturnToLobby"); })} />}
                </>}
            </div>
        </main>
    );
}
