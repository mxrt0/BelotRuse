import { useState } from "react";
import PlayerProfile from "../PlayerProfile";
import Sheet from "./Sheet";
import { ghostButton, primaryButton } from "./styles";
import { isBlockedSeat, isMuted, setMuted, useMutes } from "../../services/mutes";
import type { MuteGame } from "../../services/mutes";
import { reportReasons } from "../../services/reports";
import type { ReportReason } from "../../services/reports";
import { t } from "../../services/i18n";

/** Shown next to the name of a player whose reactions you hid. */
export function MutedIcon() {
    return <svg viewBox="0 0 16 16" aria-label={t("Реакциите са скрити")} role="img" className="size-3 shrink-0 text-white/70 sm:size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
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
                <button type="button" className={ghostButton} onClick={() => setViewing(false)}>{t("Назад")}</button>
            </div>
        : reporting === "sent"
            ? <div className="grid gap-3">
                <p role="status" className="text-sm leading-6 text-soft">
                    {t("Благодарим! Ще прегледаме сигнала.")}
                </p>
                <button type="button" className={ghostButton} onClick={onClose}>{t("Затвори")}</button>
            </div>
        : reporting
            ? <div className="grid gap-2">
                <p className="mb-1 text-sm leading-6 text-soft">{t("Какъв е проблемът?")}</p>
                {reportReasons.map(reason => (
                    <button key={reason.id} type="button" className={`${ghostButton} text-left`} disabled={reporting === "sending"}
                        onClick={() => void report(reason.id)}>{reason.label}</button>
                ))}
                <button type="button" className={ghostButton} onClick={() => setReporting(null)}>{t("Отказ")}</button>
            </div>
        : blocked
            ? <p className="text-sm leading-6 text-soft">
                {t("Този играч е блокиран. Можеш да го отблокираш от профила си.")}
            </p>
            : confirming
                ? <div className="grid gap-3">
                    <p className="text-sm leading-6 text-soft">
                        {t("Да блокираме ли {name}? Няма да се срещате в бърза игра, няма да получаваш покани от този играч и няма да виждаш реакциите му. Текущата игра продължава.", { name })}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" className={ghostButton} onClick={() => setConfirming(false)}>{t("Отказ")}</button>
                        <button type="button" className={primaryButton} disabled={blocking} onClick={() => void block()}>{t("Блокирай")}</button>
                    </div>
                </div>
                : <div className="grid gap-2">
                    {signedIn && playerId && <button type="button" className={`${ghostButton} text-left`} onClick={() => setViewing(true)}>
                        {t("Виж профила")}
                    </button>}
                    <button type="button" className={`${ghostButton} text-left`}
                        onClick={() => { setMuted(game, code, seat, name, !muted); onClose(); }}>
                        {muted ? t("Покажи реакциите на {name}", { name }) : t("Скрий реакциите на {name}", { name })}
                    </button>
                    {signedIn && <button type="button" className={`${ghostButton} text-left text-red-200 hover:text-red-100`} onClick={() => setConfirming(true)}>
                        {t("Блокирай")}
                    </button>}
                    {signedIn && onReport && <button type="button" className={`${ghostButton} text-left`} onClick={() => setReporting("choose")}>
                        {t("Докладвай")}
                    </button>}
                </div>}
    </Sheet>;
}
