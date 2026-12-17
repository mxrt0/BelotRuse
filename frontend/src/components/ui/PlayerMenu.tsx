import { useState } from "react";
import Sheet from "./Sheet";
import { ghostButton, primaryButton } from "./styles";
import { isBlockedSeat, isMuted, setMuted, useMutes } from "../../services/mutes";
import type { MuteGame } from "../../services/mutes";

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
export default function PlayerMenu({ game, code, seat, name, signedIn, onBlock, onClose }: {
    game: MuteGame;
    code: string;
    seat: string;
    name: string;
    signedIn: boolean;
    onBlock: () => Promise<boolean | void>;
    onClose: () => void;
}) {
    useMutes();
    const [confirming, setConfirming] = useState(false);
    const [blocking, setBlocking] = useState(false);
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

    return <Sheet title={name} onClose={onClose}>
        {blocked
            ? <p className="text-sm leading-6 text-[#c8d3cb]">
                Блокира този играч: реакциите са скрити и бързата игра няма да ви събира. Отблокираш от профила си.
            </p>
            : confirming
                ? <div className="grid gap-3">
                    <p className="text-sm leading-6 text-[#c8d3cb]">
                        Блокирай {name}? Няма да ви среща в бърза игра и няма да може да ви добавя или кани. Реакциите на {name} ще са скрити.
                        Тази игра продължава.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" className={ghostButton} onClick={() => setConfirming(false)}>Отказ</button>
                        <button type="button" className={primaryButton} disabled={blocking} onClick={() => void block()}>Блокирай</button>
                    </div>
                </div>
                : <div className="grid gap-2">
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
                </div>}
    </Sheet>;
}
