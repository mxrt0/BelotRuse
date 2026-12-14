import LobbyTeams from "../LobbyTeams";
import InviteFriendsButton from "../InviteFriendsButton";
import TurnTimerPicker from "../TurnTimerPicker";
import RuleSetPicker from "../RuleSetPicker";
import { ruleSetOf } from "../../services/ruleSets";
import RoomListing from "../RoomListing";
import WatcherCount from "../ui/WatcherCount";
import { goldOutlineButton, panel, primaryButton } from "../ui/styles";
import type { RoomSnapshot } from "../../types/game";
import type { LobbyMethod } from "../../hooks/useBeloteRoom";

/** The room before the game: seats and teams, bots, rules, turn timer, listing, and the host's start button. */
export default function LobbyScreen({ room, yourSeat, spectating, isHost, disabled, canStart, onAction, onStart, onEditAppearance }: {
    room: RoomSnapshot;
    yourSeat: string;
    spectating: boolean;
    isHost: boolean;
    disabled: boolean;
    canStart: boolean;
    onAction: (method: LobbyMethod, ...args: unknown[]) => Promise<void>;
    onStart: () => void;
    onEditAppearance: () => void;
}) {
    return <section className={`${panel} mx-auto max-w-2xl p-6 sm:p-8`}>
        <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-bold">Стая</h2>
            <span className="flex items-center gap-2">
                <WatcherCount count={room.spectatorCount ?? 0} />
                <span className="rounded-full bg-felt-700 px-3 py-1 text-xs text-muted">{room.players.length}/4 играчи</span>
            </span>
        </div>

        {spectating && <p className="mb-5 rounded-lg border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm text-gold-400">
            Гледате като зрител. Масата ще се покаже, щом играта започне.
        </p>}

        <LobbyTeams room={room} yourSeat={spectating ? "" : yourSeat}
            busy={spectating || disabled} isHost={isHost}
            onChooseSeat={seat => onAction("ChooseSeat", seat)}
            onSetBot={(seat, enabled) => onAction("SetBot", seat, enabled)}
            onSetBotLevel={(seat, level) => onAction("SetBotLevel", seat, level)}
            onEditAppearance={onEditAppearance} />

        {isHost && <p className="mt-3 text-center text-xs text-muted">Ботовете могат да заемат всяко свободно място.</p>}

        {isHost && room.players.length < 4 && <button type="button" disabled={disabled}
            onClick={() => void onAction("FillWithBots")} className={`${goldOutlineButton} mt-4 w-full`}>
            Запълни с ботове
        </button>}
        {!spectating && room.players.length < 4 && !room.isQuick && <div className="mt-3 flex justify-center"><InviteFriendsButton /></div>}

        {!room.isQuick && <RuleSetPicker ruleSet={ruleSetOf(room)} isHost={isHost} busy={disabled}
            onChange={ruleSet => void onAction("SetRuleSet", ruleSet)} />}

        <TurnTimerPicker seconds={room.turnSeconds} isHost={isHost} busy={disabled}
            onChange={seconds => void onAction("SetTurnTimer", seconds)} />

        <RoomListing isPublic={room.isPublic} roomName={room.roomName} isHost={isHost}
            hostName={room.players.find(player => player.isHost)?.displayName ?? ""}
            busy={disabled} onChange={(isPublic, name) => void onAction("SetListing", isPublic, name)} />

        {!spectating && <button type="button" disabled={!canStart} onClick={onStart} className={`${primaryButton} mt-7 w-full`}>
            Започни игра
        </button>}
    </section>;
}
