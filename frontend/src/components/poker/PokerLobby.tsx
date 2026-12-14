import { useState } from "react";
import RoomListing from "../RoomListing";
import InviteFriendsButton from "../InviteFriendsButton";
import VariantInfo from "./VariantInfo";
import { pokerButton, pokerInput } from "./pokerStyles";
import type { PokerSnapshot } from "../../types/poker";

/** The poker room before the first hand: six seats, bots, variant, chips and blinds, listing, and the host's start button. */
export default function PokerLobby({ state, host, disabled, send }: {
    state: PokerSnapshot;
    host: boolean;
    disabled: boolean;
    send: (method: string, ...args: unknown[]) => Promise<void>;
}) {
    // The fields follow the room's saved settings until the host edits them.
    const [settings, setSettings] = useState({ chips: String(state.startingChips), blind: String(state.smallBlind) });
    const [savedSettings, setSavedSettings] = useState(`${state.startingChips}:${state.smallBlind}`);
    const current = `${state.startingChips}:${state.smallBlind}`;
    if (current !== savedSettings) {
        setSavedSettings(current);
        setSettings({ chips: String(state.startingChips), blind: String(state.smallBlind) });
    }
    const chips = Number(settings.chips);
    const blind = Number(settings.blind);

    return <section className="mx-auto max-w-lg rounded-2xl border border-line bg-felt-800 p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between"><h1 className="text-2xl font-semibold">Покер</h1><span className="text-sm text-soft">{state.players.length}/6</span></div>
        <ul className={`${host ? "mb-3" : "mb-6"} grid gap-2`}>
            {Array.from({ length: 6 }, (_, seat) => {
                const player = state.players.find(candidate => candidate.seat === seat);
                if (!player && !host) return null;
                return <li key={seat} className={`flex min-h-12 items-center justify-between gap-2 rounded-lg px-3 py-1.5 ${player ? "bg-[#0b1812]" : "border border-dashed border-felt-700"}`}>
                    <span className={`truncate ${player ? "" : "text-sm text-soft"}`}>{player?.name ?? "Свободно място"}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-soft">
                        {player && (!player.connected ? "Офлайн" : player.isHost ? "Домакин" : player.seat === state.yourSeat ? "Вие" : player.isBot ? "Бот" : "")}
                        {host && player && !player.connected && <button type="button" disabled={disabled}
                            aria-label={`Премахни мястото на ${player.name}`} onClick={() => void send("RemovePlayer", player.seat)}
                            className="grid size-9 cursor-pointer place-items-center rounded-lg text-xl text-red-300 hover:bg-red-950/50 disabled:opacity-40">×</button>}
                        {host && (!player || player.isBot) && <button type="button" disabled={disabled}
                            aria-label={player ? `Премахни ${player.name}` : `Добави бот на място ${seat + 1}`}
                            onClick={() => void send("SetBot", seat, !player)}
                            className="min-h-9 cursor-pointer rounded-lg px-2 text-xs font-semibold text-gold-500 transition hover:bg-gold-500/10 disabled:opacity-40">
                            {player ? "Махни бота" : "Добави бот"}
                        </button>}
                    </span>
                </li>;
            })}
        </ul>
        {state.yourSeat >= 0 && state.players.length < 6 && <div className="mb-4 flex justify-center"><InviteFriendsButton /></div>}
        {host && <p className="mb-3 text-center text-xs text-soft">Ботове могат да заемат всяко свободно място.</p>}
        {host && state.players.length < 6 && <button type="button" disabled={disabled} onClick={() => void send("FillWithBots")}
            className="mb-6 min-h-11 w-full cursor-pointer rounded-xl border border-gold-500/50 px-4 py-2 text-sm font-semibold text-gold-500 transition hover:bg-gold-500/10 disabled:opacity-40">
            Запълни с ботове
        </button>}
        <div role="radiogroup" aria-label="Вариант" className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-[#0b1812] p-1">
            {(["Holdem", "Ante"] as const).map(variant => (
                <button key={variant} type="button" role="radio" aria-checked={state.variant === variant} disabled={!host || disabled}
                    onClick={() => { if (state.variant !== variant) void send("SetVariant", variant); }}
                    className={`min-h-10 rounded-lg text-sm font-semibold transition ${state.variant === variant ? "bg-gold-500 text-[#17241d]" : "text-[#d6e0d9] enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                    {variant === "Holdem" ? "Texas Hold’em" : "Ante"}
                </button>
            ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
            <label className="text-sm text-soft">Начални чипове
                <input type="number" min={100} max={1000000} disabled={!host || disabled}
                    value={settings.chips} onChange={event => setSettings(value => ({ ...value, chips: event.target.value }))} className={pokerInput} />
            </label>
            <label className="text-sm text-soft">{state.variant === "Ante" ? "Вход" : "Small blind"}
                <input type="number" min={1} max={Math.floor(chips / 4)} disabled={!host || disabled}
                    value={settings.blind} onChange={event => setSettings(value => ({ ...value, blind: event.target.value }))} className={pokerInput} />
            </label>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-soft">
            <span>{state.variant === "Ante" ? `Вход ${state.smallBlind}` : `Blinds ${state.smallBlind} / ${state.bigBlind}`}</span>
            <VariantInfo variant={state.variant} />
        </div>
        {host && <button type="button" disabled={disabled || !Number.isSafeInteger(chips) || !Number.isSafeInteger(blind)}
            onClick={() => void send("Configure", chips, blind)}
            className="mt-4 min-h-11 w-full cursor-pointer rounded-lg border border-gold-500/50 px-4 py-2 text-sm text-gold-500 disabled:opacity-40">Запази настройките</button>}
        {host ? <button type="button" disabled={disabled || state.players.length < 2 || state.players.some(player => !player.connected) ||
            chips !== state.startingChips || blind !== state.smallBlind}
            onClick={() => void send("StartGame")} className={`${pokerButton} mt-3 w-full`}>Започни играта</button>
            : <p className="mt-5 text-center text-sm text-soft">{state.isSpectator ? "Гледате като зрител. Масата ще се покаже, щом играта започне." : "Изчакваме домакина"}</p>}
        <RoomListing isPublic={state.isPublic} roomName={state.roomName} isHost={host} busy={disabled}
            hostName={state.players.find(player => player.isHost)?.name ?? ""}
            onChange={(isPublic, roomName) => void send("SetListing", isPublic, roomName)} />
    </section>;
}
