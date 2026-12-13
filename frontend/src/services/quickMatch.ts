import type { QuickQueueStatus } from "../types/game";

/** Seconds until bots fill the table, counted on the local clock from when the server's status arrived. */
export function secondsUntilBots(status: QuickQueueStatus, receivedAt: number, now: number): number {
    const left = Date.parse(status.botsAtUtc) - Date.parse(status.serverTimeUtc) - (now - receivedAt);
    return Math.max(0, Math.ceil(left / 1000));
}
