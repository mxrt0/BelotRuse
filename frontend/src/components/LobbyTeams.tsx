import type { RoomSnapshot } from "../types/game";

const teams = [
    { label: "Отбор 1", seats: ["North", "South"] },
    { label: "Отбор 2", seats: ["West", "East"] }
];

const partnerSeat: Record<string, string> = { North: "South", South: "North", West: "East", East: "West" };

export default function LobbyTeams({ room, yourSeat, busy, isHost, onChooseSeat, onSetBot }: {
    room: RoomSnapshot;
    yourSeat: string;
    busy: boolean;
    isHost: boolean;
    onChooseSeat: (seat: string) => Promise<void>;
    onSetBot: (seat: string, enabled: boolean) => Promise<void>;
}) {
    return <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {teams.map(team => <section key={team.label} aria-label={team.label}
            className="min-w-0 rounded-xl border border-felt-700 bg-felt-900/60 p-2 sm:p-3">
            <h3 className="mb-3 text-center text-sm font-bold text-gold-400">{team.label}</h3>
            <div className="flex flex-col gap-3">
                {team.seats.map(seat => {
                    const player = room.players.find(p => p.seat === seat);
                    const isYou = seat === yourSeat;
                    const isPartnerSeat = partnerSeat[yourSeat] === seat;
                    return <div key={seat} className={isHost ? "relative pb-9" : ""}><button type="button" disabled={busy || isYou}
                        aria-label={isYou ? `${player?.displayName}, вашето място` : player ? `Размени мястото си с ${player.displayName}` : `Заеми свободното място в ${team.label.toLocaleLowerCase("bg-BG")}`}
                        onClick={() => void onChooseSeat(seat)}
                        className={`flex min-h-32 w-full min-w-0 flex-col items-center justify-center gap-2 rounded-lg border px-2 py-3 text-center transition disabled:cursor-default ${isYou ? "border-gold-500/70 bg-gold-500/10" : "cursor-pointer border-felt-700 bg-felt-900 hover:border-gold-500/60 hover:bg-felt-800 disabled:opacity-50"}`}>
                        {player ? <>
                            <svg aria-hidden="true" viewBox="0 0 48 48" className="size-10 rounded-md bg-[#315c50] text-[#c3d7cd]" fill="currentColor">
                                <circle cx="24" cy="16" r="9" /><path d="M6 48v-5a18 18 0 0 1 36 0v5Z" />
                            </svg>
                            <span className="w-full truncate text-sm font-semibold">{player.displayName}</span>
                            <span className="text-xs text-muted">{!player.isConnected ? "Без връзка" : isYou ? "Вие" : player.isBot ? (isPartnerSeat ? "Бот · партньор" : "Бот") : "Размени ↔"}</span>
                        </> : <>
                            <span aria-hidden="true" className="text-3xl font-light text-muted">+</span>
                            <span className="text-xs font-semibold text-muted">Заеми място</span>
                        </>}
                    </button>
                    {isHost && (!player || player.isBot) && <button type="button" disabled={busy}
                        aria-label={player ? `Премахни ${player.displayName}` : isPartnerSeat ? "Добави бот партньор" : `Добави бот в ${team.label.toLocaleLowerCase("bg-BG")}`}
                        onClick={() => void onSetBot(seat, !player)}
                        className="absolute inset-x-0 bottom-0 min-h-9 w-full cursor-pointer rounded-lg px-2 text-xs font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40">
                        {player ? "Премахни бота" : isPartnerSeat ? "Добави партньор бот" : "Добави бот"}
                    </button>}
                    </div>;
                })}
            </div>
        </section>)}
    </div>;
}
