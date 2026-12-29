import type { RoomSyncSnapshot } from "../types/game";
import DealResultsPanel from "./DealResultsPanel";
import SuitIcon from "./SuitIcon";
import { cardName, cardRankLabels, gameNames } from "../services/localization";
import { t } from "../services/i18n";

const handPositions = {
    top: "col-start-2 row-start-1",
    left: "col-start-1 row-start-2",
    right: "col-start-3 row-start-2",
    bottom: "col-start-2 row-start-3"
} as const;

export default function DealConclusion({ state, busy, onReturnToLobby, onRematch, onQuickAgain, nextDealSeconds, positions, revealDuration, fresh }: {
    state: RoomSyncSnapshot;
    busy: boolean;
    onReturnToLobby: () => Promise<void>;
    onRematch: () => Promise<void>;
    onQuickAgain: (cup: boolean) => Promise<void>;
    nextDealSeconds: number | null;
    positions: Record<keyof typeof handPositions, string>;
    revealDuration: number;
    /** The deal ended while this page was open. */
    fresh: boolean;
}) {
    const reveal = state.dropReveal;

    if (reveal && revealDuration > 0) {
        const name = (seat: string) => seat === state.yourSeat && !state.isSpectator
            ? t("Ти")
            : state.room.players.find(p => p.seat === seat)?.displayName ?? gameNames[seat];
        return (
            <div className="grid min-h-[calc(100dvh-56px)] place-items-center px-2 pb-3 pt-24 sm:px-6 sm:pt-8">
                <section aria-labelledby="drop-reveal-title"
                    className="drop-reveal grid w-full max-w-[500px] grid-cols-[3rem_minmax(0,1fr)_3rem] grid-rows-[auto_minmax(10rem,auto)_auto] items-center gap-1.5 rounded-2xl border border-gold-500/80 bg-[#081713]/85 p-2 text-center shadow-2xl sm:grid-cols-[4rem_minmax(0,1fr)_4rem] sm:gap-3 sm:p-4"
                    style={{ animationDuration: `${revealDuration}ms` }}>
                    <div className="col-start-2 row-start-2 min-w-0 py-2">
                        <h2 id="drop-reveal-title" className="text-2xl font-black leading-tight text-paper sm:text-5xl">
                            {t("Долу картите!")}
                        </h2>
                        <p className="mt-1 truncate text-sm font-semibold text-gold-400" title={name(reveal.seat)}>
                            {reveal.seat === state.yourSeat && !state.isSpectator ? t("Свали картите") : name(reveal.seat)}
                        </p>
                    </div>
                    {(Object.keys(handPositions) as (keyof typeof handPositions)[]).map(position => {
                        const seat = positions[position];
                        const hand = reveal.hands.find(hand => hand.seat === seat);
                        if (!hand) return null;

                        const side = position === "left" || position === "right";
                        return (
                            <div key={seat} role="group" aria-label={name(seat)} className={`min-w-0 ${handPositions[position]}`}>
                                <div className={`flex justify-center gap-0.5 sm:gap-1 ${side ? "flex-col" : ""}`}>
                                    {hand.cards.map(card => (
                                        <div key={`${card.suit}:${card.rank}`} role="img"
                                            aria-label={cardName(card)}
                                            className={`flex min-w-0 items-center justify-center rounded-md border-2 bg-paper font-black leading-none text-felt-950 shadow-sm ${seat === reveal.seat ? "border-gold-500" : "border-[#182a22]"} ${side ? "h-7 w-full gap-0.5 text-sm sm:h-8 sm:text-lg [@media(max-height:520px)]:h-6" : "aspect-[5/7] w-10 flex-col text-[clamp(0.65rem,3.3vw,1rem)] sm:w-12 sm:text-xl [@media(max-height:520px)]:w-8 [@media(max-height:520px)]:text-base"}`}>
                                            <span aria-hidden="true">{cardRankLabels[card.rank]}</span>
                                            <SuitIcon suit={card.suit} colored className={side ? "size-4 sm:size-5" : "size-3/5"} />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </section>
            </div>
        );
    }

    return <div className={`mx-auto my-auto w-full max-w-2xl px-3 pb-5 pt-28 sm:px-6 sm:pt-24 ${reveal ? "drop-results-enter" : ""}`}>
        <DealResultsPanel state={state} busy={busy} onReturnToLobby={onReturnToLobby} onRematch={onRematch} onQuickAgain={onQuickAgain} nextDealSeconds={nextDealSeconds} fresh={fresh} />
    </div>;
}
