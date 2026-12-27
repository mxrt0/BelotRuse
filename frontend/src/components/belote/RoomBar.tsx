import type { ReactNode } from "react";
import SettingsMenu from "../SettingsMenu";
import SpectatorChip from "../ui/SpectatorChip";
import WatcherCount from "../ui/WatcherCount";
import RoomCodeCard from "../ui/RoomCodeCard";
import { RuleSetChip } from "../RuleSetPicker";
import { tableRulesOf } from "../../services/ruleSets";
import { useCopyFeedback } from "../../hooks/useCopyFeedback";
import type { RoomSnapshot } from "../../types/game";
import { t } from "../../services/i18n";

const leaveIcon = <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg>;

/**
 * The row above the lobby or the table: the room code (tap to copy), invite, score sheet, settings and leave.
 * In the lobby it is a large heading with buttons; during a game it shrinks to a slim toolbar.
 */
export default function RoomBar({ room, inGame, spectating, isHost, disabled, onError, onToggleListing, onOpenScoreSheet, onLeave, chatButton }: {
    room: RoomSnapshot;
    inGame: boolean;
    spectating: boolean;
    isHost: boolean;
    disabled: boolean;
    onError: (message: string) => void;
    onToggleListing: () => void;
    onOpenScoreSheet: () => void;
    onLeave: () => void;
    /** The table chat's button, shown before the score sheet. */
    chatButton?: ReactNode;
}) {
    const copy = useCopyFeedback();
    const watchers = room.spectatorCount ?? 0;
    const leaveLabel = spectating ? t("Спри наблюдаването") : inGame ? t("Напусни играта (бот ще заеме мястото ти)") : t("Напусни масата");

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(room.code);
            copy.mark(room.code);
        } catch {
            onError(t("Кодът не беше копиран. Копирай го ръчно."));
        }
    }


    if (inGame) return <div className="flex h-8 shrink-0 items-center justify-between gap-3 sm:mb-1 sm:h-9">
        <div className="flex items-center gap-2">
            <button type="button" onClick={() => void copyCode()}
                aria-label={t("Копирай кода на масата {code}", { code: room.code })} title={t("Копирай кода на масата")}
                className="cursor-pointer rounded px-1 py-2 font-mono text-xs tracking-widest text-muted hover:bg-white/5 hover:text-white">
                {room.code}
            </button>
            {copy.copied === room.code && <span key={copy.count} role="status" className="copy-feedback text-xs text-gold-400">{t("Копирано ✓")}</span>}
            {spectating && <SpectatorChip />}
            <RuleSetChip rules={tableRulesOf(room)} />
            <WatcherCount count={watchers} />
            {isHost && !room.isQuick && <button type="button" disabled={disabled} onClick={onToggleListing}
                aria-label={room.isPublic ? t("Публична маса. Направи я частна") : t("Частна маса. Направи я публична")}
                title={room.isPublic ? t("Публична: вижда се в списъка") : t("Частна: само с код или покана")}
                className="grid size-8 cursor-pointer place-items-center rounded text-sm hover:bg-white/5 disabled:opacity-40">
                {room.isPublic ? "🌐" : "🔒"}
            </button>}
        </div>
        <div className="flex gap-3">
            {chatButton}
            <button type="button" onClick={onOpenScoreSheet} aria-label={t("Тефтер")} title={t("Тефтер")}
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6Z" /><path d="M6 3v18M4 7h4M4 12h4M4 17h4M11 8h5M11 12h5M11 16h3" />
                </svg>
            </button>
            <SettingsMenu />
            <button type="button" onClick={onLeave} disabled={disabled} aria-label={leaveLabel} title={leaveLabel}
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-red-300 transition hover:bg-red-950/80 disabled:cursor-not-allowed disabled:opacity-50">
                {leaveIcon}
            </button>
        </div>
    </div>;

    // The code and the invite lead in the lobby; leaving is a small icon after them.
    return <RoomCodeCard code={room.code} game="belote">
        {chatButton && <div className="grid min-h-14 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">{chatButton}</div>}
        <button type="button" onClick={onLeave} disabled={disabled} aria-label={leaveLabel} title={leaveLabel}
            className="grid min-h-14 w-12 shrink-0 cursor-pointer place-items-center rounded-xl border border-red-900/50 bg-red-950/40 text-red-300 transition hover:bg-red-950/80 disabled:cursor-not-allowed disabled:opacity-50">
            {leaveIcon}
        </button>
    </RoomCodeCard>;
}
