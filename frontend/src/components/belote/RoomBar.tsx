import SettingsMenu from "../SettingsMenu";
import SpectatorChip from "../ui/SpectatorChip";
import WatcherCount from "../ui/WatcherCount";
import { ClassicChip } from "../RuleSetPicker";
import { ruleSetOf } from "../../services/ruleSets";
import { useCopyFeedback } from "../../hooks/useCopyFeedback";
import { inviteLink } from "../../services/invite";
import type { RoomSnapshot } from "../../types/game";

const leaveIcon = <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg>;

/**
 * The row above the lobby or the table: the room code (tap to copy), invite, score sheet, settings and leave.
 * In the lobby it is a large heading with buttons; during a game it shrinks to a slim toolbar.
 */
export default function RoomBar({ room, inGame, spectating, isHost, disabled, onError, onToggleListing, onOpenScoreSheet, onLeave }: {
    room: RoomSnapshot;
    inGame: boolean;
    spectating: boolean;
    isHost: boolean;
    disabled: boolean;
    onError: (message: string) => void;
    onToggleListing: () => void;
    onOpenScoreSheet: () => void;
    onLeave: () => void;
}) {
    const copy = useCopyFeedback();
    const watchers = room.spectatorCount ?? 0;
    const leaveLabel = spectating ? "Спри да гледаш" : inGame ? "Напусни играта (бот ще заеме мястото ви)" : "Напусни стаята";

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(room.code);
            copy.mark(room.code);
        } catch {
            onError("Кодът не беше копиран. Копирайте го ръчно.");
        }
    }

    async function shareInvite() {
        const url = inviteLink(room.code, window.location);
        if (navigator.share) {
            try {
                await navigator.share({ title: "BelotRuse", text: `Ела да играем белот! Стая ${room.code}`, url });
                return;
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
            }
        }
        try {
            await navigator.clipboard.writeText(url);
            copy.mark(`link:${room.code}`);
        } catch {
            onError("Връзката не беше копирана. Изпратете кода на стаята.");
        }
    }

    const copiedNote = (text: string) => <span key={copy.count} role="status" className="copy-feedback">{text}</span>;

    if (inGame) return <div className="flex h-8 shrink-0 items-center justify-between gap-3 sm:mb-1 sm:h-9">
        <div className="flex items-center gap-2">
            <button type="button" onClick={() => void copyCode()}
                aria-label={`Копирай кода на стаята ${room.code}`} title="Копирай кода на стаята"
                className="cursor-pointer rounded px-1 py-2 font-mono text-xs tracking-widest text-muted hover:bg-white/5 hover:text-white">
                {room.code}
            </button>
            {copy.copied === room.code && <span key={copy.count} role="status" className="copy-feedback text-xs text-gold-400">Копирано ✓</span>}
            {spectating && <SpectatorChip />}
            {ruleSetOf(room) === "classic" && <ClassicChip />}
            <WatcherCount count={watchers} />
            {isHost && !room.isQuick && <button type="button" disabled={disabled} onClick={onToggleListing}
                aria-label={room.isPublic ? "Публична стая. Направи я частна" : "Частна стая. Направи я публична"}
                title={room.isPublic ? "Публична: вижда се в списъка" : "Частна: само с код или покана"}
                className="grid size-8 cursor-pointer place-items-center rounded text-sm hover:bg-white/5 disabled:opacity-40">
                {room.isPublic ? "🌐" : "🔒"}
            </button>}
        </div>
        <div className="flex gap-3">
            <button type="button" onClick={onOpenScoreSheet} aria-label="Тефтер" title="Тефтер"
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

    return <div className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <h1 className="font-mono text-4xl font-extrabold tracking-[0.15em] sm:text-5xl">{room.code}</h1>
        <div className="flex gap-3">
            <button type="button" onClick={() => void copyCode()}
                className="flex-1 cursor-pointer rounded-lg border border-felt-700 bg-felt-800 px-5 py-3 text-sm font-semibold transition hover:bg-[#263d30] sm:flex-none">
                {copy.copied === room.code ? copiedNote("Копирано ✓") : "Копирай кода"}
            </button>
            <button type="button" onClick={() => void shareInvite()}
                className="flex-1 cursor-pointer rounded-lg border border-gold-500/40 bg-gold-500/10 px-5 py-3 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/20 sm:flex-none">
                {copy.copied === `link:${room.code}` ? copiedNote("Връзката е копирана ✓") : "Покани"}
            </button>
            <button type="button" onClick={onLeave} disabled={disabled} aria-label={leaveLabel} title={leaveLabel}
                className="flex-1 cursor-pointer rounded-lg border border-red-900/50 bg-red-950/40 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-950/80 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none">
                {spectating ? "Спри да гледаш" : "Напусни стаята"}
            </button>
        </div>
    </div>;
}
