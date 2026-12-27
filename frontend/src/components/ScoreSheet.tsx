import { useEffect, useRef, useState } from "react";
import type { DealRecord, DealReview, RoomSyncSnapshot } from "../types/game";
import LastDealReview from "./LastDealReview";
import SuitIcon from "./SuitIcon";
import { useLatest } from "../hooks/useLatest";
import { useReturnFocus } from "../hooks/useReturnFocus";
import { RuleSetChip } from "./RuleSetPicker";
import { tableRulesOf } from "../services/ruleSets";
import { isSuitContract } from "../services/callouts";
import { gameNames } from "../services/localization";
import { teamLabels } from "../services/teams";
import { t } from "../services/i18n";

const shortContract: Record<string, string> = { NoTrump: t("БК"), AllTrump: t("ВК") };

function signed(value: number) {
    return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0";
}

function Badge({ tone, children }: { tone: "rose" | "amber" | "gold" | "muted"; children: string }) {
    const tones = {
        rose: "bg-rose-400/15 text-rose-200",
        amber: "bg-amber-300/15 text-amber-200",
        gold: "bg-gold-500/20 text-gold-400",
        muted: "bg-white/10 text-muted"
    };
    return <span className={`rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide ${tones[tone]}`}>{children}</span>;
}

function Cell({ total, delta, kertik, awarded }: { total: number; delta: number; kertik: number; awarded: number }) {
    return (
        <td className="px-3 py-2.5 text-right align-top">
            <div className="text-base font-bold tabular-nums text-white">{total}</div>
            <div className="flex flex-wrap justify-end gap-1 pt-0.5 text-xs tabular-nums text-muted">
                <span>{signed(delta)}</span>
                {/* The delta already includes the kertik, so the badge only names it. */}
                {kertik > 0 && <Badge tone="rose">{t("Кертик")}</Badge>}
                {awarded > 0 && <Badge tone="amber">{t("+{awarded} висящи", { awarded })}</Badge>}
            </div>
        </td>
    );
}

// The viewer's team ("Ние") is always the left column, as in the score panel.
export default function ScoreSheet({ state, hideLatest, onClose, loadLastDeal }: {
    state: RoomSyncSnapshot;
    hideLatest: boolean;
    onClose: () => void;
    loadLastDeal: () => Promise<DealReview | null>;
}) {
    const [view, setView] = useState<"score" | "review">("score");
    const closeButton = useRef<HTMLButtonElement>(null);
    const close = useLatest(onClose);
    useReturnFocus();
    const us = state.yourSeat === "North" || state.yourSeat === "South";
    const labels = teamLabels(state.isSpectator);
    const all = state.dealHistory ?? [];
    const lines = hideLatest ? all.slice(0, -1) : all;
    const latest = lines.at(-1);
    const name = (seat: string) => state.room.players.find(player => player.seat === seat)?.displayName ?? "—";
    const ours = (line: DealRecord) => us
        ? { delta: line.northSouthDelta, total: line.northSouthTotal, kertik: line.northSouthKertik }
        : { delta: line.westEastDelta, total: line.westEastTotal, kertik: line.westEastKertik };
    const theirs = (line: DealRecord) => us
        ? { delta: line.westEastDelta, total: line.westEastTotal, kertik: line.westEastKertik }
        : { delta: line.northSouthDelta, total: line.northSouthTotal, kertik: line.northSouthKertik };
    const ourTeam = us ? "NorthSouth" : "WestEast";
    const theirTeam = us ? "WestEast" : "NorthSouth";
    const awardedTo = (line: DealRecord, team: string) => line.hangingAwardedTo === team ? line.hangingPointsAwarded : 0;

    useEffect(() => {
        closeButton.current?.focus();
        function onKey(event: KeyboardEvent) {
            if (event.key === "Escape") close.current();
        }
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [close]);

    return (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-stretch sm:justify-end">
            <button type="button" aria-label={t("Затвори тефтера")} tabIndex={-1} onClick={onClose}
                className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[2px]" />
            <section role="dialog" aria-modal="true" aria-labelledby="score-sheet-title"
                className="score-sheet-enter relative flex max-h-[85dvh] w-full flex-col rounded-t-2xl border border-felt-700 bg-felt-800 text-ink shadow-2xl sm:max-h-none sm:w-[400px] sm:rounded-none sm:rounded-l-2xl">
                <header className="flex items-center justify-between gap-3 border-b border-felt-700 px-5 py-4">
                    <div>
                        <h2 id="score-sheet-title" className="flex items-center gap-2 text-lg font-semibold">{t("Тефтер")}<RuleSetChip rules={tableRulesOf(state.room)} /></h2>
                        <p className="text-xs text-muted">{lines.length ? `${lines.length} ${lines.length === 1 ? t("раздаване") : t("раздавания")}` : t("Още няма изиграни раздавания")}</p>
                    </div>
                    <button ref={closeButton} type="button" onClick={onClose} aria-label={t("Затвори")}
                        className="grid size-9 cursor-pointer place-items-center rounded-lg text-xl text-muted transition hover:bg-white/10 hover:text-white">×</button>
                </header>

                {/* While the latest result is still being revealed at the table, its review waits too. */}
                {lines.length > 0 && !hideLatest && <div role="tablist" aria-label={t("Тефтер")} className="flex gap-1 border-b border-felt-700 px-5 py-2">
                    {([["score", t("Резултати")], ["review", t("Последна ръка")]] as const).map(([id, label]) => (
                        <button key={id} type="button" role="tab" aria-selected={view === id} aria-controls={`score-sheet-${id}`} id={`score-sheet-tab-${id}`}
                            onClick={() => setView(id)}
                            className={`min-h-9 cursor-pointer rounded-xl px-3 text-sm font-semibold transition ${view === id ? "bg-gold-500/20 text-gold-400" : "text-soft hover:bg-white/5 hover:text-ink"}`}>
                            {label}
                        </button>
                    ))}
                </div>}

                {view === "review" && lines.length > 0 && !hideLatest
                    ? <div id="score-sheet-review" role="tabpanel" aria-labelledby="score-sheet-tab-review" className="min-h-0 flex-1 overflow-y-auto">
                        <LastDealReview state={state} line={all.at(-1)} load={loadLastDeal} />
                    </div>
                    : <div id="score-sheet-score" role="tabpanel" aria-labelledby="score-sheet-tab-score" className="min-h-0 flex-1 overflow-y-auto">
                    <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-felt-900 text-xs uppercase tracking-wide text-muted">
                            <tr>
                                <th scope="col" className="w-10 px-3 py-2 text-left font-semibold">{t("№")}</th>
                                <th scope="col" className="px-2 py-2 text-left font-semibold">{t("Обява")}</th>
                                <th scope="col" className="px-3 py-2 text-right font-semibold">{labels[0]}</th>
                                <th scope="col" className="px-3 py-2 text-right font-semibold">{labels[1]}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-felt-700">
                            {lines.map(line => {
                                const called = name(line.callerSeat);
                                const contract = gameNames[line.contract] ?? line.contract;
                                return (
                                    <tr key={line.number}>
                                        <td className="px-3 py-2.5 align-top text-xs tabular-nums text-muted">{line.number}</td>
                                        <td className="px-2 py-2.5 align-top">
                                            <div className="flex items-center gap-1.5 font-semibold" aria-label={`${line.multiplier > 1 ? t("{multiplier} пъти ", { multiplier: line.multiplier }) : ""}${contract}`}>
                                                {line.multiplier > 1 && <span className="text-xs text-gold-400">{line.multiplier}×</span>}
                                                {isSuitContract(line.contract)
                                                    ? <span className="grid size-5 place-items-center rounded bg-paper"><SuitIcon suit={line.contract} colored className="size-3.5" /></span>
                                                    : <span className="rounded bg-paper px-1 text-xs font-black text-felt-950">{shortContract[line.contract]}</span>}
                                                <span className="truncate text-xs font-normal text-slate-300">{called}</span>
                                            </div>
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                {line.outcome === "Failed" && <Badge tone="rose">{t("Вътре")}</Badge>}
                                                {line.outcome === "Hanging" && <Badge tone="amber">{t("Виси {hangingPointsAdded}", { hangingPointsAdded: line.hangingPointsAdded })}</Badge>}
                                                {line.isCapot && <Badge tone="gold">{t("Капо")}</Badge>}
                                            </div>
                                        </td>
                                        <Cell {...ours(line)} awarded={awardedTo(line, ourTeam)} />
                                        <Cell {...theirs(line)} awarded={awardedTo(line, theirTeam)} />
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>}

                {latest && <footer className="border-t border-felt-700 bg-felt-900/70 px-5 py-3">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-muted">{t("Общо")}</span>
                        <span className="font-bold tabular-nums"><span className="text-gold-400">{ours(latest).total}</span> : {theirs(latest).total}</span>
                    </div>
                    {latest.pendingHangingPoints > 0 && <p className="mt-1 text-right text-xs text-amber-200">{t("Висящи точки: {pendingHangingPoints}", { pendingHangingPoints: latest.pendingHangingPoints })}</p>}
                </footer>}
            </section>
        </div>
    );
}
