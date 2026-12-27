import { useState } from "react";
import RoomListing from "../RoomListing";
import InviteFriendsButton from "../InviteFriendsButton";
import VariantInfo from "./VariantInfo";
import RoomSettings, { StartHint } from "../ui/RoomSettings";
import { labels } from "../../services/uiText";
import { pokerButton, pokerInput } from "./pokerStyles";
import type { PokerSnapshot } from "../../types/poker";
import { t } from "../../services/i18n";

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
    const dirty = chips !== state.startingChips || blind !== state.smallBlind;
    const startBlocker = state.players.length < 2 ? t("Нужни са поне 2 играчи. Добави бот или покани приятел.")
        : state.players.some(player => !player.connected) ? t("Изчакай играчите без връзка или ги премахни.")
            : dirty ? t("Запази настройките, преди да започнеш.") : null;

    return <section className="mx-auto max-w-lg rounded-2xl border border-line bg-felt-800 p-4 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-soft">{t("Места")} <span className="tabular-nums text-ink">{state.players.length}/6</span></h2>
            {host && state.players.length < 6 && <button type="button" disabled={disabled} onClick={() => void send("FillWithBots")}
                className="min-h-9 cursor-pointer rounded-xl px-2 text-sm font-medium text-gold-400 underline decoration-gold-500/40 underline-offset-4 transition hover:text-gold-300 disabled:opacity-40">
                {labels.fillWithBots}
            </button>}
        </div>
        <ul className="mb-3 grid gap-2">
            {Array.from({ length: 6 }, (_, seat) => {
                const player = state.players.find(candidate => candidate.seat === seat);
                if (!player && !host) return null;
                return <li key={seat} className={`flex min-h-12 items-center justify-between gap-2 rounded-xl px-3 py-1.5 ${player ? "bg-felt-950" : "border border-dashed border-felt-700"}`}>
                    <span className={`truncate ${player ? "" : "text-sm text-soft"}`}>{player?.name ?? t("Свободно място")}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-soft">
                        {player && (!player.connected ? t("Офлайн") : player.isHost ? t("Домакин") : player.seat === state.yourSeat ? t("Ти") : player.isBot ? t("Бот") : "")}
                        {host && player && !player.connected && <button type="button" disabled={disabled}
                            aria-label={t("Премахни мястото на {name}", { name: player.name })} onClick={() => void send("RemovePlayer", player.seat)}
                            className="grid size-9 cursor-pointer place-items-center rounded-lg text-xl text-red-300 hover:bg-red-950/50 disabled:opacity-40">×</button>}
                        {host && (!player || player.isBot) && <button type="button" disabled={disabled}
                            aria-label={player ? t("Махни бота {name}", { name: player.name }) : t("Добави бот на място {value}", { value: seat + 1 })}
                            onClick={() => void send("SetBot", seat, !player)}
                            className="min-h-9 cursor-pointer rounded-xl px-2 text-xs font-semibold text-gold-500 transition hover:bg-gold-500/10 disabled:opacity-40">
                            {player ? t("Махни бота") : t("Добави бот")}
                        </button>}
                    </span>
                </li>;
            })}
        </ul>
        {state.yourSeat >= 0 && state.players.length < 6 && <div className="mb-1 flex justify-center"><InviteFriendsButton /></div>}
        <RoomSettings summary={[state.variant === "Ante" ? "Ante" : "Texas Hold’em", t("{startingChips} чипа", { startingChips: state.startingChips }), state.isPublic ? t("Публична") : t("Частна")].join(" · ")}>
            <div role="radiogroup" aria-label={t("Вариант")} className="mt-1 mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-felt-950 p-1">
                {(["Holdem", "Ante"] as const).map(variant => (
                    <button key={variant} type="button" role="radio" aria-checked={state.variant === variant} disabled={!host || disabled}
                        onClick={() => { if (state.variant !== variant) void send("SetVariant", variant); }}
                        className={`min-h-10 rounded-xl text-sm font-semibold transition ${state.variant === variant ? "bg-gold-500 text-felt-950" : "text-soft enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                        {variant === "Holdem" ? "Texas Hold’em" : "Ante"}
                    </button>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
                <label className="text-sm text-soft">{t("Начални чипове")}
                    <input type="number" min={100} max={1000000} disabled={!host || disabled}
                        value={settings.chips} onChange={event => setSettings(value => ({ ...value, chips: event.target.value }))} className={pokerInput} />
                </label>
                <label className="text-sm text-soft">{state.variant === "Ante" ? t("Вход##ante") : "Small blind"}
                    <input type="number" min={1} max={Math.floor(chips / 4)} disabled={!host || disabled}
                        value={settings.blind} onChange={event => setSettings(value => ({ ...value, blind: event.target.value }))} className={pokerInput} />
                </label>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-soft">
                <span>{state.variant === "Ante" ? t("Вход {smallBlind}", { smallBlind: state.smallBlind }) : `Blinds ${state.smallBlind} / ${state.bigBlind}`}</span>
                <VariantInfo variant={state.variant} />
            </div>
            {host && <button type="button" disabled={disabled || !dirty || !Number.isSafeInteger(chips) || !Number.isSafeInteger(blind)}
                onClick={() => void send("Configure", chips, blind)}
                className="mt-3 min-h-11 w-full cursor-pointer rounded-xl border border-gold-500/50 px-4 py-2 text-sm font-semibold text-gold-500 disabled:cursor-default disabled:opacity-40">{t("Запази")}</button>}
            <RoomListing isPublic={state.isPublic} roomName={state.roomName} isHost={host} busy={disabled}
                hostName={state.players.find(player => player.isHost)?.name ?? ""}
                onChange={(isPublic, roomName) => void send("SetListing", isPublic, roomName)} />
        </RoomSettings>
        {host ? <>
            <button type="button" disabled={disabled || startBlocker !== null}
                onClick={() => void send("StartGame")} className={`${pokerButton} mt-4 w-full`}>{labels.startGame}</button>
            {startBlocker && <StartHint>{startBlocker}</StartHint>}
        </> : <p className="mt-4 text-center text-sm text-soft">{state.isSpectator ? t("Наблюдаваш като зрител.") : t("Домакинът започва играта.")}</p>}
    </section>;
}
