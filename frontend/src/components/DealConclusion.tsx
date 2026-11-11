import { useEffect, useState } from "react";
import type { RoomSyncSnapshot } from "../types/game";
import DealResultsPanel from "./DealResultsPanel";
import PlayingCard from "./PlayingCard";

export default function DealConclusion({ state, busy, onReturnToLobby, nextDealSeconds, seats }: {
    state: RoomSyncSnapshot;
    busy: boolean;
    onReturnToLobby: () => Promise<void>;
    nextDealSeconds: number | null;
    seats: string[];
}) {
    const reveal = state.dropReveal;
    const remaining = reveal && state.game
        ? Math.max(0, Date.parse(reveal.endsAtUtc) - Date.parse(state.game.serverTimeUtc)) : 0;
    const [finished, setFinished] = useState(false);
    useEffect(() => {
        if (!remaining) return;
        const timer = window.setTimeout(() => setFinished(true), remaining);
        return () => window.clearTimeout(timer);
    }, [remaining]);

    if (reveal && remaining > 0 && !finished) {
        const name = (seat: string) => seat === state.yourSeat ? "Вие" : state.room.players.find(p => p.seat === seat)?.displayName ?? seat;
        return (
            <section aria-labelledby="drop-reveal-title" className="drop-reveal rounded-2xl border border-[#e5be78]/60 bg-[#101e19] p-3 text-center shadow-xl sm:p-5" style={{ animationDuration: `${remaining}ms` }}>
                <h2 id="drop-reveal-title" className="text-xl font-bold text-[#e5be78] sm:text-2xl">{reveal.seat === state.yourSeat ? "Свалихте картите" : `${name(reveal.seat)} свали картите`}</h2>
                <div className="mt-4 grid gap-2 sm:grid-cols-2 sm:gap-3">
                    {seats.map(seat => {
                        const hand = reveal.hands.find(hand => hand.seat === seat);
                        if (!hand) return null;
                        return <div key={seat} className={`min-w-0 rounded-lg border p-2 ${seat === reveal.seat ? "border-[#e5be78]/60 bg-[#e5be78]/10" : "border-white/10 bg-white/5"}`}>
                            <h3 className="mb-2 truncate text-sm font-semibold">{name(seat)}</h3>
                            <div className="flex justify-center -space-x-7 sm:-space-x-8">
                                {hand.cards.map(card => <PlayingCard key={`${card.suit}:${card.rank}`} card={card} small />)}
                            </div>
                        </div>;
                    })}
                </div>
            </section>
        );
    }

    return <div className={reveal ? "drop-results-enter" : undefined}>
        <DealResultsPanel state={state} busy={busy} onReturnToLobby={onReturnToLobby} nextDealSeconds={nextDealSeconds} />
    </div>;
}
