import LobbyTeams from "../LobbyTeams";
import InviteFriendsButton from "../InviteFriendsButton";
import TurnTimerPicker from "../TurnTimerPicker";
import RuleSetPicker from "../RuleSetPicker";
import { houseRulesOf, ruleSetOf, tableRulesNames, tableRulesOf } from "../../services/ruleSets";
import RoomListing from "../RoomListing";
import RoomSettings, { StartHint } from "../ui/RoomSettings";
import WatcherCount from "../ui/WatcherCount";
import { labels } from "../../services/uiText";
import { panel, primaryButton } from "../ui/styles";
import type { RoomSnapshot } from "../../types/game";
import type { LobbyMethod } from "../../hooks/useBeloteRoom";
import { t } from "../../services/i18n";

/** The room before the game: seats and bots first, then the collapsed room settings and the host's start button. */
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
    const ruleSet = ruleSetOf(room);
    const missing = 4 - room.players.length;
    const summary = [!room.isQuick && tableRulesNames[tableRulesOf(room)], t("{turnSeconds} с", { turnSeconds: room.turnSeconds }), room.isPublic ? t("Публична") : t("Частна")].filter(Boolean).join(" · ");

    return <section className={`${panel} mx-auto max-w-2xl p-4 sm:p-6`}>
        <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-soft">{t("Места")} <span className="tabular-nums text-ink">{room.players.length}/4</span></h2>
            <span className="flex items-center gap-2">
                <WatcherCount count={room.spectatorCount ?? 0} />
                {isHost && missing > 0 && <button type="button" disabled={disabled} onClick={() => void onAction("FillWithBots")}
                    className="min-h-9 cursor-pointer rounded-xl px-2 text-sm font-medium text-gold-400 underline decoration-gold-500/40 underline-offset-4 transition hover:text-gold-300 disabled:opacity-40">
                    {labels.fillWithBots}
                </button>}
            </span>
        </div>

        {spectating && <p className="mb-3 rounded-lg border border-gold-500/30 bg-gold-500/10 px-3 py-2 text-sm text-gold-400">
            {t("Наблюдаваш като зрител.")}
        </p>}

        <LobbyTeams room={room} yourSeat={spectating ? "" : yourSeat}
            busy={spectating || disabled} isHost={isHost}
            onChooseSeat={seat => onAction("ChooseSeat", seat)}
            onSetBot={(seat, enabled) => onAction("SetBot", seat, enabled)}
            onRemovePlayer={seat => onAction("RemovePlayer", seat)}
            onSetBotLevel={(seat, level) => onAction("SetBotLevel", seat, level)}
            onEditAppearance={onEditAppearance} />

        {!spectating && missing > 0 && !room.isQuick && <div className="mt-3 flex justify-center"><InviteFriendsButton /></div>}

        <RoomSettings summary={summary}>
            {!room.isQuick && <RuleSetPicker ruleSet={ruleSet} houseRules={houseRulesOf(room)} isCustom={room.isCustomRules ?? false}
                isHost={isHost} busy={disabled}
                onChange={value => void onAction("SetRuleSet", value)}
                onHouseRule={(rule, value) => void onAction("SetHouseRule", rule, value)} />}
            <TurnTimerPicker seconds={room.turnSeconds} isHost={isHost} busy={disabled}
                onChange={seconds => void onAction("SetTurnTimer", seconds)} />
            <RoomListing isPublic={room.isPublic} roomName={room.roomName} isHost={isHost}
                hostName={room.players.find(player => player.isHost)?.displayName ?? ""}
                busy={disabled} onChange={(isPublic, name) => void onAction("SetListing", isPublic, name)} />
        </RoomSettings>

        {!spectating && (isHost ? <>
            <button type="button" disabled={!canStart} onClick={onStart} className={`${primaryButton} mt-4 w-full`}>{labels.startGame}</button>
            {missing > 0 && <StartHint>{t("Нужни са 4 играчи. Добави бот или покани приятел.")}</StartHint>}
        </> : <p className="mt-4 text-center text-sm text-muted">{t("Домакинът започва играта.")}</p>)}
    </section>;
}
