import { useEffect, useState } from "react";
import type { GameSnapshot } from "../types/game";
import { t } from "../services/i18n";

export default function ActionTimer({ game }: { game: GameSnapshot }) {
    const initial = Math.max(0, Date.parse(game.actionDeadlineUtc ?? "") - Date.parse(game.serverTimeUtc));
    const [remaining, setRemaining] = useState(Number.isFinite(initial) ? initial : 0);
    useEffect(() => {
        const started = performance.now();
        const timer = window.setInterval(() => {
            setRemaining(Math.max(0, initial - (performance.now() - started)));
        }, 100);
        return () => window.clearInterval(timer);
    }, [initial]);
    if (!game.actionDeadlineUtc || remaining > game.actionDurationSeconds * 1000) return null;
    const seconds = Math.ceil(remaining / 1000);
    const percent = Math.min(100, remaining / (game.actionDurationSeconds * 1000) * 100);
    // Warn for the last five seconds, or the last third of a short turn.
    const warning = seconds <= Math.min(5, Math.ceil(game.actionDurationSeconds / 3));
    return (
        <div role="timer" aria-live="off" aria-label={t("{seconds} секунди остават", { seconds })} className="mt-1.5 w-full min-w-10">
            <div className="h-1.5 overflow-hidden rounded-sm bg-black/35">
                <div className={`h-full transition-[width] duration-100 ease-linear motion-reduce:transition-none ${warning ? "bg-rose-400" : "bg-gold-500"}`} style={{ width: `${percent}%` }} />
            </div>
        </div>
    );
}
