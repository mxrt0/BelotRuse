import { useEffect, useState } from "react";
import type { QuickQueueStatus } from "../../types/game";
import { ghostButton, panel } from "../ui/styles";
import { secondsUntilBots } from "../../services/quickMatch";
import { t } from "../../services/i18n";


/** Shown while looking for a quick match: the seats filling up, a countdown to bots, and a cancel button. */
export default function QuickMatchSearch({ queue, busy, onCancel, seats = 4 }: {
    queue: QuickQueueStatus & { receivedAt: number; cup?: boolean; league?: boolean };
    busy: boolean;
    onCancel: () => void;
    /** 4 for Belote, 2 for Santase. */
    seats?: number;
}) {
    const [now, setNow] = useState(() => performance.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(performance.now()), 250);
        return () => window.clearInterval(timer);
    }, []);
    const seconds = secondsUntilBots(queue, queue.receivedAt, now);
    const waiting = Math.min(seats, Math.max(1, queue.waiting));

    return <section aria-live="polite" className={`${panel} mx-auto mt-10 flex max-w-lg flex-col items-center px-6 py-10 text-center sm:mt-16`}>
        <div className="mb-7 grid grid-cols-2 gap-3" aria-hidden="true">
            {Array.from({ length: seats }, (_, seat) => <span key={seat}
                className={`grid size-14 place-items-center rounded-2xl border text-2xl transition-colors duration-500 ${seat < waiting
                    ? "border-gold-500/60 bg-gold-500/15 text-gold-400"
                    : "quick-seat-pulse border-dashed border-line text-soft"}`}>
                {seat < waiting ? "♠" : "?"}
            </span>)}
        </div>
        {queue.cup && <p className="mb-2 text-sm font-medium text-gold-400">{t("🏆 Игра от турнира")}</p>}
        {queue.league && <p className="mb-2 text-sm font-medium text-gold-400">{t("👥 Игра от лигата")}</p>}
        <h1 className="text-2xl font-semibold">{seats === 2 ? t("Търсим противник…") : t("Търсим играчи…")}</h1>
        <p className="mt-2 text-sm text-muted">
            {queue.league ? t("Играеш само с членове на лигата") : queue.cup ? t("Играеш само с участници в турнира") : queue.waiting <= 1 ? t("Засега си само ти") : t("{waiting} играчи чакат", { waiting: queue.waiting })}
        </p>
        <p className="mt-6 text-sm text-gold-400">
            {queue.league ? seats === 2 ? t("Играта започва, щом се включи още един член на лигата.") : t("Играта започва, щом се съберат поне двама от лигата.")
                : seconds > 0 ? seats === 2 ? t("Ако никой не дойде, играеш срещу бот след {seconds} сек.", { seconds }) : t("Ботове заемат празните места след {seconds} сек.", { seconds }) : t("Играта започва…")}
        </p>
        <button type="button" disabled={busy} onClick={onCancel} className={`${ghostButton} mt-8`}>{t("Откажи")}</button>
    </section>;
}
