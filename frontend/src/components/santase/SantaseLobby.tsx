import type { BotLevel } from "../../types/game";
import type { SantasePlayer, SantaseSnapshot } from "../../types/santase";
import PlayerAvatar from "../PlayerAvatar";
import RoomListing from "../RoomListing";
import InviteFriendsButton from "../InviteFriendsButton";
import RoomSettings, { StartHint } from "../ui/RoomSettings";
import { labels } from "../../services/uiText";
import { primaryButton } from "../ui/styles";
import { locale, t } from "../../services/i18n";

const levels: { id: BotLevel; name: string; note: string }[] = [
    { id: "Easy", name: t("Лесен"), note: t("Играе случайни карти") },
    { id: "Normal", name: t("Нормален"), note: t("Пази козовете, брои точките") },
    { id: "Hard", name: t("Труден"), note: t("Планира играта докрай") }
];

/** The two seats before the first deal: the host, the opponent or a bot, the turn timer, listing and the start button. */
export default function SantaseLobby({ state, host, disabled, send }: {
    state: SantaseSnapshot;
    host: boolean;
    disabled: boolean;
    send: (method: string, ...args: unknown[]) => Promise<void>;
}) {
    const hostSeat = state.players.find(player => player.isHost)?.seat ?? 0;
    const opponentSeat = 1 - hostSeat;
    const opponent = state.players.find(player => player.seat === opponentSeat);
    const startBlocker = !opponent ? t("Нужен е противник. Добави бот или покани приятел.")
        : state.players.some(player => !player.connected) ? t("Изчакай противника да се върне или освободи мястото.") : null;

    return <section className="mx-auto max-w-lg rounded-2xl border border-line bg-felt-800 p-4 sm:p-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            <Seat player={state.players.find(player => player.seat === hostSeat)} you={state.yourSeat === hostSeat} />
            <span aria-hidden="true" className="text-sm font-semibold text-muted">{t("срещу")}</span>
            <Seat player={opponent} you={state.yourSeat === opponentSeat} />
        </div>

        {host && <div className="mt-4">
            <p className="mb-2 text-center text-sm font-medium text-soft">{opponent && !opponent.isBot ? t("Противникът е тук") : t("Играй срещу бот")}</p>
            {(!opponent || opponent.isBot) && <div role="radiogroup" aria-label={t("Ниво на бота")} className="grid grid-cols-3 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                {levels.map(level => {
                    const selected = opponent?.isBot && (opponent.botLevel ?? "Normal") === level.id;
                    return <button key={level.id} type="button" role="radio" aria-checked={!!selected} disabled={disabled}
                        title={level.note}
                        onClick={() => { if (!selected) void send("SetBot", true, level.id); }}
                        className={`min-h-11 rounded-xl px-1 text-sm font-semibold transition ${selected ? "bg-gold-500 text-felt-950" : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default disabled:opacity-60`}>
                        {level.name}
                    </button>;
                })}
            </div>}
            {opponent?.isBot && <button type="button" disabled={disabled} onClick={() => void send("SetBot", false)}
                className="mx-auto mt-2 block min-h-9 cursor-pointer rounded-xl px-3 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40">
                {t("Махни бота")}
            </button>}
            {opponent && !opponent.isBot && !opponent.connected && <button type="button" disabled={disabled} onClick={() => void send("RemovePlayer")}
                className="mx-auto mt-2 block min-h-9 cursor-pointer rounded-xl px-3 text-xs font-semibold text-red-300 transition hover:bg-red-950/50 disabled:opacity-40">
                {t("Освободи мястото на {name}", { name: opponent.name })}
            </button>}
        </div>}

        {state.yourSeat >= 0 && !opponent && <div className="mt-3 flex justify-center"><InviteFriendsButton /></div>}

        <RoomSettings summary={[t("{turnSeconds} сек. за ход", { turnSeconds: state.turnSeconds }), t("До 11 точки"), state.isPublic ? t("Публична") : t("Частна")].join(" · ")}>
            <fieldset disabled={!host || disabled}>
                <legend className="mb-2 text-sm font-medium text-soft">{t("Време за ход")}</legend>
                <div role="radiogroup" aria-label={t("Време за ход в секунди")} className="grid grid-cols-6 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                    {state.turnTimerChoices.map(choice => {
                        const selected = choice === state.turnSeconds;
                        return <button key={choice} type="button" role="radio" aria-checked={selected} aria-label={t("{choice} секунди", { choice })}
                            onClick={() => { if (!selected) void send("SetTurnTimer", choice); }}
                            className={`min-h-10 rounded-xl text-sm font-semibold tabular-nums transition ${selected ? "bg-gold-500 text-felt-950" : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                            {t("{choice}с", { choice })}
                        </button>;
                    })}
                </div>
            </fieldset>
            <RoomListing isPublic={state.isPublic} roomName={state.roomName} isHost={host} busy={disabled}
                hostName={state.players.find(player => player.isHost)?.name ?? ""}
                onChange={(isPublic, roomName) => void send("SetListing", isPublic, roomName)} />
        </RoomSettings>

        {host ? <>
            <button type="button" disabled={disabled || startBlocker !== null}
                onClick={() => void send("StartGame")} className={`${primaryButton} mt-4 w-full`}>{labels.startGame}</button>
            {startBlocker && <StartHint>{startBlocker}</StartHint>}
        </> : <p className="mt-4 text-center text-sm text-soft">{state.isSpectator ? t("Наблюдаваш като зрител.") : t("Домакинът започва играта.")}</p>}
    </section>;
}

function Seat({ player, you }: { player: SantasePlayer | undefined; you: boolean }) {
    const level = player?.isBot ? levels.find(item => item.id === (player.botLevel ?? "Normal")) : undefined;
    return <div className={`flex min-h-28 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-center ${you ? "border-gold-500/70 bg-gold-500/10" : player ? "border-felt-700 bg-felt-900" : "border-dashed border-felt-700"}`}>
        {player ? <>
            <span className="size-12"><PlayerAvatar photo={player.photo} /></span>
            <span className="w-full truncate text-sm font-semibold">{player.name}</span>
            <span className="text-xs text-muted">{!player.connected ? t("Без връзка") : you ? t("Ти") : level ? t("Бот · {value}", { value: level.name.toLocaleLowerCase(locale) }) : player.isHost ? t("Домакин") : t("Противник")}</span>
        </> : <>
            <span aria-hidden="true" className="text-3xl font-light text-muted">?</span>
            <span className="text-xs font-semibold text-muted">{t("Свободно място")}</span>
        </>}
    </div>;
}
