import type { BotLevel, RoomSnapshot } from "../types/game";
import PlayerAvatar from "./PlayerAvatar";

const teams = [
    { label: "Отбор 1", seats: ["North", "South"] },
    { label: "Отбор 2", seats: ["West", "East"] }
];

const levelNames: Record<BotLevel, string> = { Easy: "Лесен", Normal: "Нормален", Hard: "Труден" };

// The level button cycles Лесен → Нормален → Труден → Лесен.
const nextLevel: Record<BotLevel, BotLevel> = { Easy: "Normal", Normal: "Hard", Hard: "Easy" };
const levelStyles: Record<BotLevel, string> = {
    Easy: "bg-white/5 text-slate-300 hover:bg-white/10",
    Normal: "bg-gold-500/15 text-gold-400 hover:bg-gold-500/25",
    Hard: "bg-red-500/15 text-red-300 hover:bg-red-500/25"
};

export default function LobbyTeams({ room, yourSeat, busy, isHost, onChooseSeat, onSetBot, onRemovePlayer, onSetBotLevel, onEditAppearance }: {
    room: RoomSnapshot;
    yourSeat: string;
    busy: boolean;
    isHost: boolean;
    onChooseSeat: (seat: string) => Promise<void>;
    onSetBot: (seat: string, enabled: boolean) => Promise<void>;
    onRemovePlayer: (seat: string) => Promise<void>;
    onSetBotLevel: (seat: string, level: BotLevel) => Promise<void>;
    onEditAppearance: () => void;
}) {
    return <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {teams.map(team => <section key={team.label} aria-label={team.label}
            className="min-w-0 rounded-xl border border-felt-700 bg-felt-900/60 p-2 sm:p-3">
            <h3 className="mb-2 text-center text-xs font-bold text-gold-400">{team.label}</h3>
            <div className="flex flex-col gap-2">
                {team.seats.map(seat => {
                    const player = room.players.find(p => p.seat === seat);
                    const isYou = seat === yourSeat;
                    return <div key={seat} className={isHost ? "relative pb-10" : ""}><button type="button" disabled={busy && !isYou}
                        onClick={() => isYou ? onEditAppearance() : void onChooseSeat(seat)}
                        className={`flex min-h-24 w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-center transition disabled:cursor-default ${isYou ? "cursor-pointer border-gold-500/70 bg-gold-500/10 hover:bg-gold-500/15" : "cursor-pointer border-felt-700 bg-felt-900 hover:border-gold-500/60 hover:bg-felt-800 disabled:opacity-50"}`}>
                        {player ? <>
                            <span className="size-10"><PlayerAvatar avatar={player.avatar} color={player.color} photo={player.photo} /></span>
                            <span className="w-full truncate text-sm font-semibold">{player.displayName}</span>
                            <span className="text-xs text-muted">{!player.isConnected ? "Без връзка" : isYou ? "Ти" : player.isBot ? (isHost ? "Бот" : `Бот · ${levelNames[player.botLevel ?? "Normal"].toLocaleLowerCase("bg-BG")}`) : "Размени ↔"}</span>
                            <span className="sr-only">{isYou ? "Смени аватара" : "Размени мястото си с този играч"}</span>
                        </> : <>
                            <span aria-hidden="true" className="text-3xl font-light text-muted">+</span>
                            <span className="text-xs font-semibold text-muted">Заеми място<span className="sr-only"> в {team.label.toLocaleLowerCase("bg-BG")}</span></span>
                        </>}
                    </button>
                    {isHost && !player && <button type="button" disabled={busy}
                        aria-label={`Добави бот в ${team.label.toLocaleLowerCase("bg-BG")}`}
                        onClick={() => void onSetBot(seat, true)}
                        className="absolute inset-x-0 bottom-0 min-h-9 w-full cursor-pointer rounded-xl px-2 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40">
                        Добави бот
                    </button>}
                    {isHost && player && !player.isBot && !player.isConnected && <button type="button" disabled={busy}
                        aria-label={`Освободи мястото на ${player.displayName}`}
                        onClick={() => void onRemovePlayer(seat)}
                        className="absolute inset-x-0 bottom-0 min-h-9 w-full cursor-pointer rounded-xl px-2 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40">
                        Освободи мястото
                    </button>}
                    {isHost && player?.isBot && <div className="absolute inset-x-0 bottom-0 flex min-h-9 sm:gap-1">
                        <button type="button" disabled={busy}
                            aria-label={`Трудност на ${player.displayName}: ${levelNames[player.botLevel ?? "Normal"]}. Смени`}
                            onClick={() => void onSetBotLevel(seat, nextLevel[player.botLevel ?? "Normal"])}
                            className={`flex-auto cursor-pointer rounded-lg px-0.5 sm:flex-1 text-xs font-semibold transition disabled:opacity-40 ${levelStyles[player.botLevel ?? "Normal"]}`}>
                            {levelNames[player.botLevel ?? "Normal"]}
                        </button>
                        <button type="button" disabled={busy}
                            aria-label={`Махни ${player.displayName}`}
                            onClick={() => void onSetBot(seat, false)}
                            className="flex-auto cursor-pointer rounded-lg px-0.5 text-xs font-semibold text-gold-400 sm:flex-1 transition hover:bg-gold-500/10 disabled:opacity-40">
                            Махни
                        </button>
                    </div>}
                    </div>;
                })}
            </div>
        </section>)}
    </div>;
}
