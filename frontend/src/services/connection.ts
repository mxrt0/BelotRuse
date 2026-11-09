export function retryDelay(attempt: number): number {
    return Math.min(1000 * 2 ** Math.min(attempt, 5), 30000);
}

export function isSessionRejected(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return message.includes("HubException:") &&
        /Room not found\.|Invalid reconnect credentials\.|Room code and reconnect token are required\./.test(message);
}
