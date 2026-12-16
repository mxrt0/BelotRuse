import type { BotLevel } from "../../types/game";
import type { SantasePlayer, SantaseSnapshot } from "../../types/santase";
import PlayerAvatar from "../PlayerAvatar";
import RoomListing from "../RoomListing";
import InviteFriendsButton from "../InviteFriendsButton";
import RoomSettings, { StartHint } from "../ui/RoomSettings";
import { labels } from "../../services/uiText";
import { primaryButton } from "../ui/styles";

const levels: { id: BotLevel; name: string; note: string }[] = [
    { id: "Easy", name: "Лесен", note: "Играе наслуки" },
    { id: "Normal", name: "Нормален", note: "Пази козовете, брои точките" },
    { id: "Hard", name: "Труден", note: "Смята до последната ръка" }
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
    const startBlocker = !opponent ? "Нужен е противник. Добави бот или покани приятел."
        : state.players.some(player => !player.connected) ? "Изчакай противника да се върне или освободи мястото." : null;

    return <section className="mx-auto max-w-lg rounded-2xl border border-line bg-felt-800 p-4 sm:p-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            <Seat player={state.players.find(player => player.seat === hostSeat)} you={state.yourSeat === hostSeat} />
            <span aria-hidden="true" className="text-sm font-semibold text-muted">срещу</span>
            <Seat player={opponent} you={state.yourSeat === opponentSeat} />
        </div>

        {host && <div className="mt-4">
            <p className="mb-2 text-center text-sm font-medium text-soft">{opponent && !opponent.isBot ? "Противникът е тук" : "Играй срещу бот"}</p>
            {(!opponent || opponent.isBot) && <div role="radiogroup" aria-label="Ниво на бота" className="grid grid-cols-3 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                {levels.map(level => {
                    const selected = opponent?.isBot && (opponent.botLevel ?? "Normal") === level.id;
                    return <button key={level.id} type="button" role="radio" aria-checked={!!selected} disabled={disabled}
                        title={level.note}
                        onClick={() => { if (!selected) void send("SetBot", true, level.id); }}
                        className={`min-h-11 rounded-lg px-1 text-sm font-semibold transition ${selected ? "bg-gold-500 text-felt-950" : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default disabled:opacity-60`}>
                        {level.name}
                    </button>;
                })}
            </div>}
            {opponent?.isBot && <button type="button" disabled={disabled} onClick={() => void send("SetBot", false)}
                className="mx-auto mt-2 block min-h-9 cursor-pointer rounded-lg px-3 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40">
                Махни бота и чакай човек
            </button>}
            {opponent && !opponent.isBot && !opponent.connected && <button type="button" disabled={disabled} onClick={() => void send("RemovePlayer")}
                className="mx-auto mt-2 block min-h-9 cursor-pointer rounded-lg px-3 text-xs font-semibold text-red-300 transition hover:bg-red-950/50 disabled:opacity-40">
                Освободи мястото на {opponent.name}
            </button>}
        </div>}

        {state.yourSeat >= 0 && !opponent && <div className="mt-3 flex justify-center"><InviteFriendsButton /></div>}

        <RoomSettings summary={[`${state.turnSeconds} сек. за ход`, "До 11 точки", state.isPublic ? "Публична" : "Частна"].join(" · ")}>
            <fieldset disabled={!host || disabled}>
                <legend className="mb-2 text-sm font-medium text-soft">Време за ход</legend>
                <div role="radiogroup" aria-label="Време за ход в секунди" className="grid grid-cols-6 gap-1 rounded-xl border border-felt-700 bg-felt-900 p-1">
                    {state.turnTimerChoices.map(choice => {
                        const selected = choice === state.turnSeconds;
                        return <button key={choice} type="button" role="radio" aria-checked={selected} aria-label={`${choice} секунди`}
                            onClick={() => { if (!selected) void send("SetTurnTimer", choice); }}
                            className={`min-h-10 rounded-lg text-sm font-semibold tabular-nums transition ${selected ? "bg-gold-500 text-felt-950" : "text-slate-300 enabled:cursor-pointer enabled:hover:bg-white/10"} disabled:cursor-default`}>
                            {choice}с
                        </button>;
                    })}
                </div>
                {!host && <p className="mt-2 text-center text-xs text-muted">Домакинът избира времето за ход.</p>}
            </fieldset>
            <RoomListing isPublic={state.isPublic} roomName={state.roomName} isHost={host} busy={disabled}
                hostName={state.players.find(player => player.isHost)?.name ?? ""}
                onChange={(isPublic, roomName) => void send("SetListing", isPublic, roomName)} />
        </RoomSettings>

        {host ? <>
            <button type="button" disabled={disabled || startBlocker !== null}
                onClick={() => void send("StartGame")} className={`${primaryButton} mt-4 w-full`}>{labels.startGame}</button>
            {startBlocker && <StartHint>{startBlocker}</StartHint>}
        </> : <p className="mt-4 text-center text-sm text-soft">{state.isSpectator ? "Гледаш като зрител. Масата се показва, щом играта започне." : "Домакинът започва играта."}</p>}
    </section>;
}

function Seat({ player, you }: { player: SantasePlayer | undefined; you: boolean }) {
    const level = player?.isBot ? levels.find(item => item.id === (player.botLevel ?? "Normal")) : undefined;
    return <div className={`flex min-h-28 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-center ${you ? "border-gold-500/70 bg-gold-500/10" : player ? "border-felt-700 bg-felt-900" : "border-dashed border-felt-700"}`}>
        {player ? <>
            <span className="size-12"><PlayerAvatar photo={player.photo} /></span>
            <span className="w-full truncate text-sm font-semibold">{player.name}</span>
            <span className="text-xs text-muted">{!player.connected ? "Без връзка" : you ? "Вие" : level ? `Бот · ${level.name.toLocaleLowerCase("bg-BG")}` : player.isHost ? "Домакин" : "Противник"}</span>
        </> : <>
            <span aria-hidden="true" className="text-3xl font-light text-muted">?</span>
            <span className="text-xs font-semibold text-muted">Свободно място</span>
        </>}
    </div>;
}
