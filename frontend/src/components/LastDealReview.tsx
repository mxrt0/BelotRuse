import { useEffect, useState } from "react";
import type { CardDto, DealRecord, DealReview, RoomSyncSnapshot } from "../types/game";
import { cardName, cardRankLabels, gameNames } from "../services/localization";
import { isSuitContract } from "../services/callouts";
import { teamLabels } from "../services/teams";
import { Announcement } from "./DealResultsPanel";
import SuitIcon from "./SuitIcon";
import { t } from "../services/i18n";

const red = (suit: string) => suit === "Hearts" || suit === "Diamonds";

function MiniCard({ card, winning }: { card: CardDto; winning: boolean }) {
    return (
        <span className={`inline-flex items-center gap-0.5 rounded-md bg-paper px-1.5 py-0.5 text-sm font-bold ${red(card.suit) ? "text-[#be2940]" : "text-felt-950"} ${winning ? "ring-2 ring-gold-500 ring-offset-1 ring-offset-felt-800" : ""}`}
            aria-label={`${cardName(card)}${winning ? t(", взема") : ""}`}>
            <span aria-hidden="true">{cardRankLabels[card.rank]}</span>
            <SuitIcon suit={card.suit} colored className="size-3.5" />
        </span>
    );
}

function bidText(kind: string, contract: string | null) {
    if (kind === "Bid" && contract) return gameNames[contract] ?? contract;
    return kind === "Pass" ? t("Пас") : kind === "Contra" ? t("Контра") : kind === "Recontra" ? t("Реконтра") : kind;
}

/**
 * "Последна ръка": the last finished deal as the table saw it, loaded from the server when opened.
 * Only finished deals are kept, so nothing here was hidden from anyone at the table.
 */
export default function LastDealReview({ state, line, load }: {
    state: RoomSyncSnapshot;
    line: DealRecord | undefined;
    load: () => Promise<DealReview | null>;
}) {
    const [review, setReview] = useState<DealReview | null | "loading" | "failed">("loading");
    const latest = state.dealHistory?.at(-1)?.number;

    useEffect(() => {
        let current = true;
        load().then(found => { if (current) setReview(found); }, () => { if (current) setReview("failed"); });
        return () => { current = false; };
        // A newly finished deal replaces the review.
    }, [load, latest]);

    if (review === "loading") return <p className="px-5 py-8 text-center text-sm text-muted">{t("Зареждаме…")}</p>;
    if (review === "failed") return <p role="alert" className="px-5 py-8 text-center text-sm text-rose-200">{t("Не успяхме да заредим ръката. Опитай пак.")}</p>;
    if (!review) return <p className="px-5 py-8 text-center text-sm text-muted">{t("Още няма завършена ръка.")}</p>;

    const name = (seat: string) => state.room.players.find(player => player.seat === seat)?.displayName ?? gameNames[seat] ?? seat;
    const us = state.yourSeat === "North" || state.yourSeat === "South" ? 0 : 1;
    const labels = teamLabels(state.isSpectator);
    const contract = gameNames[review.contract] ?? review.contract;
    const declarations = review.announcements.filter(claim => !claim.isBelote);
    const belotes = review.announcements.filter(claim => claim.isBelote);

    return (
        <div className="space-y-5 px-5 py-4">
            <div>
                <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    <span className="text-muted">{t("Ръка {number}", { number: review.number })}</span>
                    {isSuitContract(review.contract) && <span className="grid size-6 place-items-center rounded bg-paper"><SuitIcon suit={review.contract} colored className="size-4" /></span>}
                    {review.multiplier > 1 && <span className="text-gold-400">{review.multiplier}×</span>}
                    <span>{contract}</span>
                </h3>
                <p className="mt-0.5 text-sm text-soft">
                    {t("Обяви {name}", { name: name(review.callerSeat) })}
                    {line && <> · {line.outcome === "Failed" ? t("вътре") : line.outcome === "Hanging" ? t("виси") : t("изкарана")}{line.isCapot ? t(", капо") : ""}</>}
                </p>
            </div>

            <section aria-labelledby="review-bids">
                <h4 id="review-bids" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("Наддаване")}</h4>
                <ol className="flex flex-wrap gap-1.5">
                    {review.bids.map((bid, index) => (
                        <li key={index} className={`rounded-lg px-2 py-1 text-xs ${bid.kind === "Pass" ? "bg-white/5 text-soft" : "bg-gold-500/15 text-gold-400"}`}>
                            <span className="text-ink">{name(bid.seat)}</span>: {bidText(bid.kind, bid.contract)}
                        </li>
                    ))}
                </ol>
            </section>

            <section aria-labelledby="review-tricks">
                <h4 id="review-tricks" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("Ръце")}</h4>
                <ol className="divide-y divide-felt-700 rounded-xl border border-felt-700">
                    {review.tricks.map((trick, index) => (
                        <li key={index} className="flex items-start gap-2 px-2.5 py-2">
                            <span className="w-4 shrink-0 pt-4 text-right text-xs tabular-nums text-muted">{index + 1}</span>
                            <div className="grid min-w-0 flex-1 grid-cols-4 gap-1">
                                {trick.plays.map(play => (
                                    <div key={play.seat} className="flex min-w-0 flex-col items-center gap-1">
                                        <span className={`w-full truncate text-center text-[11px] ${play.seat === trick.winnerSeat ? "font-semibold text-gold-400" : "text-soft"}`}>{name(play.seat)}</span>
                                        <MiniCard card={play.card} winning={play.seat === trick.winnerSeat} />
                                    </div>
                                ))}
                            </div>
                        </li>
                    ))}
                </ol>
                {review.tricks.length < 8 && <p className="mt-2 text-xs text-muted">{t("Останалите карти бяха свалени.")}</p>}
            </section>

            {(declarations.length > 0 || belotes.length > 0) && <section aria-labelledby="review-declarations">
                <h4 id="review-declarations" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("Обяви")}</h4>
                <ul className="space-y-1.5 text-sm">
                    {[...declarations, ...belotes].map((claim, index) => (
                        <li key={index} className="flex items-center justify-between gap-3">
                            <span className="text-soft">{labels[claim.team === us ? 0 : 1]}{claim.isBelote ? t(" · белот") : ""}</span>
                            <Announcement cards={claim.cards} points={claim.points} isCanceled={claim.isCanceled} />
                        </li>
                    ))}
                </ul>
            </section>}
        </div>
    );
}
