import { useRef, useState } from "react";
import type { AvailableAnnouncement, CardDto } from "../types/game";
import SuitIcon from "./SuitIcon";
import { gameNames } from "../services/localization";
import { declarationName } from "../services/callouts";

const ranks: Record<string, string> = { Seven: "7", Eight: "8", Nine: "9", Ten: "10", Jack: "J", Queen: "Q", King: "K", Ace: "A" };
const keyOf = (a: AvailableAnnouncement) => a.cards.map(c => `${c.suit}:${c.rank}`).sort().join("|");
const overlaps = (a: AvailableAnnouncement, b: AvailableAnnouncement) => a.cards.some(c => b.cards.some(other => c.suit === other.suit && c.rank === other.rank));

function SuitBadge({ suit }: { suit: string }) {
    return <span className={`flex size-7 shrink-0 items-center justify-center rounded-full bg-[#fff9eb] ${suit === "Hearts" || suit === "Diamonds" ? "text-[#bd3545]" : "text-[#17241d]"}`}>
        <SuitIcon suit={suit} className="size-5" />
    </span>;
}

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
            className="overflow-hidden rounded-lg border-2 border-[#e5be78] bg-[#091613]/90 p-3 text-[#fff9eb] shadow-2xl backdrop-blur-sm sm:p-5">
            <h2 id="announcement-title" className="mb-2 text-center text-base font-semibold sm:mb-3 sm:text-lg">Декларации</h2>
            <div className="max-h-[min(24dvh,156px)] overflow-y-auto sm:max-h-[35vh]">
                {beloteCard && <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-[#e5be78]/30 px-1 py-2 sm:py-3">
                    <span className="flex items-center gap-2">
                        <input type="checkbox" checked={belote} disabled={disabled} onChange={e => setBelote(e.target.checked)}
                            aria-label={`Белот ${gameNames[beloteCard.suit]}`} className="size-5 accent-sky-400" />
                        <span className="text-base font-medium sm:text-lg">Белот</span>
                    </span>
                    <span className="flex items-center gap-2" aria-hidden="true">
                        <SuitBadge suit={beloteCard.suit} />
                        <span className="w-12 text-right text-lg font-semibold tabular-nums text-[#f4bf62] sm:text-xl">+20</span>
                    </span>
                </label>}
                {announcements.map(a => {
                    const key = keyOf(a);
                    const carre = a.kind === "FourOfAKind";
                    const name = declarationName(carre, a.cards.length);
                    // Quart and quint are named by their points ("50", "100"), so they need no separate bonus.
                    const bonus = carre || a.cards.length === 3 ? `+${a.points}` : null;
                    return <label key={key} className="flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-[#e5be78]/30 px-1 py-2 sm:py-3 last:border-b-0">
                        <span className="flex items-center gap-2">
                            <input type="checkbox" checked={selected.has(key)} disabled={disabled}
                                aria-label={`${name} ${gameNames[a.suit ?? a.rank ?? ""] ?? ""}, ${a.points} точки`}
                                onChange={e => setSelected(previous => {
                                    const next = new Set(previous);
                                    if (e.target.checked) {
                                        for (const other of announcements) if (overlaps(a, other)) next.delete(keyOf(other));
                                        next.add(key);
                                    } else next.delete(key);
                                    return next;
                                })}
                                className="h-5 w-5 shrink-0 accent-sky-400" />
                            <span className="text-base font-medium sm:text-lg">{name}</span>
                        </span>
                        <span className="flex items-center gap-2" aria-hidden="true">
                            {a.suit && <SuitBadge suit={a.suit} />}
                            <span className="text-base tracking-wider sm:text-xl">{carre ? `4x ${ranks[a.rank!]}` : a.cards.toReversed().map(c => ranks[c.rank]).join(" ")}</span>
                            <span className="w-12 text-right text-lg font-semibold tabular-nums text-[#f4bf62] sm:text-xl">{bonus}</span>
                        </span>
                    </label>;
                })}
            </div>
            {failed && <p role="alert" className="mt-2 text-xs text-rose-200">Декларацията не беше приета. Опитайте отново.</p>}
            <button type="submit" disabled={disabled} className="mt-3 min-h-11 w-full cursor-pointer rounded-lg bg-[#e5be78] py-2 text-base font-bold text-[#17241d] transition hover:bg-[#f5d99c] disabled:cursor-not-allowed disabled:opacity-50 sm:text-lg">{submitting ? "Изчакайте…" : "Продължи"}</button>
        </form>
    );
}
