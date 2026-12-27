import { useRef, useState } from "react";
import type { AvailableAnnouncement, CardDto } from "../types/game";
import SuitIcon from "./SuitIcon";
import { gameNames } from "../services/localization";
import { declarationName } from "../services/callouts";
import { t } from "../services/i18n";

const ranks: Record<string, string> = { Seven: "7", Eight: "8", Nine: "9", Ten: "10", Jack: "J", Queen: "Q", King: "K", Ace: "A" };
const keyOf = (a: AvailableAnnouncement) => a.cards.map(c => `${c.suit}:${c.rank}`).sort().join("|");
const overlaps = (a: AvailableAnnouncement, b: AvailableAnnouncement) => a.cards.some(c => b.cards.some(other => c.suit === other.suit && c.rank === other.rank));

export default function AnnouncementPanel({ announcements, beloteCard, busy, onContinue }: {
    announcements: AvailableAnnouncement[];
    beloteCard?: CardDto;
    busy: boolean;
    onContinue: (announcements: AvailableAnnouncement[], belote: boolean) => Promise<boolean>;
}) {
    const [selected, setSelected] = useState<Set<string>>(() => {
        const choices: AvailableAnnouncement[] = [];
        for (const a of [...announcements].sort((a, b) => b.points - a.points)) {
            if (!choices.some(other => overlaps(a, other))) choices.push(a);
        }
        return new Set(choices.map(keyOf));
    });
    const [submitting, setSubmitting] = useState(false);
    const [belote, setBelote] = useState(true);
    const [failed, setFailed] = useState(false);
    const pending = useRef(false);
    const disabled = busy || submitting;

    async function submit() {
        if (disabled || pending.current) return;
        pending.current = true;
        setSubmitting(true);
        setFailed(false);
        try {
            const success = await onContinue(announcements.filter(a => selected.has(keyOf(a))), !!beloteCard && belote);
            setFailed(!success);
        } catch {
            setFailed(true);
        } finally {
            pending.current = false;
            setSubmitting(false);
        }
    }

    return (
        <form aria-labelledby="announcement-title" onSubmit={e => { e.preventDefault(); void submit(); }}
            className="overflow-hidden rounded-lg border-2 border-gold-500 bg-[#091613]/90 p-3 text-paper shadow-2xl backdrop-blur-sm sm:p-5">
            <h2 id="announcement-title" className="mb-3 text-center text-lg font-medium uppercase tracking-wide sm:mb-5 sm:text-2xl">{t("Избери декларация")}</h2>
            <div className="max-h-[min(24dvh,156px)] overflow-y-auto sm:max-h-[35vh]">
                {beloteCard && <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-gold-500/30 px-1 py-2 sm:py-4">
                    <span className="flex items-center gap-2">
                        <input type="checkbox" checked={belote} disabled={disabled} onChange={e => setBelote(e.target.checked)}
                            aria-label={t("Белот {gameNames}", { gameNames: gameNames[beloteCard.suit] })} className="size-5 accent-sky-400" />
                        <span className="text-base uppercase sm:text-xl">{t("Белот")}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xl"><SuitIcon suit={beloteCard.suit}
                        className={`size-7 ${["Hearts", "Diamonds"].includes(beloteCard.suit) ? "text-rose-400" : ""}`} />K Q</span>
                </label>}
                {announcements.map(a => {
                    const key = keyOf(a);
                    const name = declarationName(a.kind === "FourOfAKind", a.cards.length);
                    return <label key={key} className="flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-gold-500/30 px-1 py-2 sm:py-4 last:border-b-0">
                        <span className="flex items-center gap-2">
                            <input type="checkbox" checked={selected.has(key)} disabled={disabled}
                                aria-label={t("{name} {value}, {points} точки", { name, value: gameNames[a.suit ?? a.rank ?? ""] ?? "", points: a.points })}
                                onChange={e => setSelected(previous => {
                                    const next = new Set(previous);
                                    if (e.target.checked) {
                                        for (const other of announcements) if (overlaps(a, other)) next.delete(keyOf(other));
                                        next.add(key);
                                    } else next.delete(key);
                                    return next;
                                })}
                                className="h-5 w-5 shrink-0 accent-sky-400" />
                            <span className="text-base uppercase sm:text-xl">{name}</span>
                        </span>
                        <span className="flex items-center gap-1.5" aria-hidden="true">
                            {a.suit && <span className={`mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper ${a.suit === "Hearts" || a.suit === "Diamonds" ? "text-[#bd3545]" : "text-felt-950"}`}><SuitIcon suit={a.suit} className="h-6 w-6" /></span>}
                            <span className="text-lg tracking-wider sm:text-2xl">{a.kind === "FourOfAKind" ? `4 × ${ranks[a.rank!]}` : a.cards.toReversed().map(c => ranks[c.rank]).join(" ")}</span>
                        </span>
                    </label>;
                })}
            </div>
            {failed && <p role="alert" className="mt-2 text-xs text-rose-200">{t("Декларацията не беше приета. Опитай отново.")}</p>}
            <button type="submit" disabled={disabled} className="mt-4 w-full cursor-pointer rounded-md bg-gold-500 py-2 text-base font-semibold sm:py-3 sm:text-xl uppercase text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-50 sm:text-2xl">{submitting ? t("Изчакай…") : t("Продължи")}</button>
        </form>
    );
}
