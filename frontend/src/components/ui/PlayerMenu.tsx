import { useState } from "react";
import PlayerProfile from "../PlayerProfile";
import Sheet from "./Sheet";
import { ghostButton, primaryButton } from "./styles";
import { isBlockedSeat, isMuted, setMuted, useMutes } from "../../services/mutes";
import type { MuteGame } from "../../services/mutes";
import { reportReasons } from "../../services/reports";
import type { ReportReason } from "../../services/reports";

/** Shown next to the name of a player whose reactions you hid. */
export function MutedIcon() {
    return <svg viewBox="0 0 16 16" aria-label="Реакциите са скрити" role="img" className="size-3 shrink-0 text-white/70 sm:size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z" /><path d="m2 2 12 12" />
    </svg>;
}

/**
 * What you can do about another player at the table: hide their reactions for yourself, or (signed in) block them,
 * so quick match never seats you together and they can't add or invite you. The game itself goes on.
 */
export default function PlayerMenu({ game, code, seat, name, playerId, signedIn, onBlock, onReport, onClose }: {
    game: MuteGame;
    code: string;
    seat: string;
    name: string;
    /** The address of their page, when they are signed in. It opens in this panel, so nobody leaves the table for it. */
    playerId?: string | null;
    signedIn: boolean;
    onBlock: () => Promise<boolean | void>;
    /** Resolves false when the server refused; the page shows why. */
    onReport?: (reason: ReportReason) => Promise<boolean | void>;
    onClose: () => void;
}) {
    useMutes();
    const [confirming, setConfirming] = useState(false);
    const [reporting, setReporting] = useState<"choose" | "sending" | "sent" | null>(null);
    const [blocking, setBlocking] = useState(false);
    const [viewing, setViewing] = useState(false);
    const blocked = isBlockedSeat(game, code, seat);
    const muted = isMuted(game, code, seat, name);

    async function block() {
        setBlocking(true);
        try {
            if (await onBlock() !== false) onClose();
        } finally {
            setBlocking(false);
        }
    }

    async function report(reason: ReportReason) {
        setReporting("sending");
        if (await onReport!(reason) === false) onClose();
        else setReporting("sent");
    }

    return <Sheet title={name} onClose={onClose}>
        {viewing && playerId
            ? <div className="grid gap-5">
                <PlayerProfile id={playerId} inPanel />
                <button type="button" className={ghostButton} onClick={() => setViewing(false)}>Назад</button>
            </div>
        : reporting === "sent"
            ? <div className="grid gap-3">
                <p role="status" className="text-sm leading-6 text-[#c8d3cb]">
                    Благодарим! Ще прегледаме сигнала. Ако не искаш да играеш с {name}, можеш и да блокираш.
                </p>
                <button type="button" className={ghostButton} onClick={onClose}>Затвори</button>
            </div>
        : reporting
            ? <div className="grid gap-2">
                <p className="mb-1 text-sm leading-6 text-[#c8d3cb]">Какъв е проблемът?</p>
                {reportReasons.map(reason => (
                    <button key={reason.id} type="button" className={`${ghostButton} text-left`} disabled={reporting === "sending"}
                        onClick={() => void report(reason.id)}>{reason.label}</button>
                ))}
                <button type="button" className={ghostButton} onClick={() => setReporting(null)}>Отказ</button>
            </div>
        : blocked
            ? <p className="text-sm leading-6 text-[#c8d3cb]">
                Блокира този играч: реакциите са скрити и бързата игра няма да ви събира. Отблокираш от профила си.
            </p>
            : confirming
                ? <div className="grid gap-3">
                    <p className="text-sm leading-6 text-[#c8d3cb]">
                        Блокирай {name}? Няма да ви среща в бърза игра и няма да може да те добавя или кани. Реакциите на {name} ще са скрити.
                        Тази игра продължава.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" className={ghostButton} onClick={() => setConfirming(false)}>Отказ</button>
                        <button type="button" className={primaryButton} disabled={blocking} onClick={() => void block()}>Блокирай</button>
                    </div>
                </div>
                : <div className="grid gap-2">
                    {signedIn && playerId && <button type="button" className={`${ghostButton} text-left`} onClick={() => setViewing(true)}>
                        Виж профила
                        <span className="block text-xs font-normal text-[#9fb0a6]">Ранг, победи и постижения.</span>
                    </button>}
                    <button type="button" className={`${ghostButton} text-left`}
                        onClick={() => { setMuted(game, code, seat, name, !muted); onClose(); }}>
                        {muted ? `Покажи реакциите на ${name}` : `Скрий реакциите на ${name}`}
                        <span className="block text-xs font-normal text-[#9fb0a6]">
                            {muted ? "Емоджитата и репликите отново ще се виждат." : "Само за теб, докато си на тази маса."}
                        </span>
                    </button>
                    {signedIn && <button type="button" className={`${ghostButton} text-left text-red-200 hover:text-red-100`} onClick={() => setConfirming(true)}>
                        Блокирай
                        <span className="block text-xs font-normal text-[#9fb0a6]">Само играчи с профил. Отблокираш от профила си.</span>
                    </button>}
                    {signedIn && onReport && <button type="button" className={`${ghostButton} text-left`} onClick={() => setReporting("choose")}>
                        Докладвай
                        <span className="block text-xs font-normal text-[#9fb0a6]">Обиди, неприлично име, спам или нечестна игра.</span>
                    </button>}
                </div>}
    </Sheet>;
}
