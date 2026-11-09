import type { GamePlayerInfo } from "../types/game";

export interface DealFlight { seat: string; handIndex: number; delay: number }
export interface CutOrigin { x: number; y: number; width: number; height: number; cardWidth: number; position: number; angle: number }
export interface DealBatch { id: number; flights: DealFlight[]; cutFrom?: CutOrigin }
export const CUT_DURATION = 1100;
export const FLIGHT_DURATION = 420;
export const DEAL_REVEAL_LEAD = 60;

export function planDeal(previous: Record<string, number>, players: GamePlayerInfo[], dealer: string): DealFlight[] {
    const seats = ["North", "West", "South", "East"];
    const start = (seats.indexOf(dealer) + 1) % seats.length;
    const order = seats.map((_, i) => seats[(start + i) % seats.length]);
    const remaining = Object.fromEntries(players.filter(p => seats.includes(p.seat))
        .map(p => [p.seat, Math.max(0, p.cardCount - (previous[p.seat] ?? p.cardCount))]));
    const next = { ...previous };
    const flights: DealFlight[] = [];
    // Deal the same 3-card then 2-card packets used by the engine.
    while (Object.values(remaining).some(count => count > 0)) {
        for (const seat of order) {
            const packet = Math.min(3, remaining[seat] ?? 0);
            for (let i = 0; i < packet; i++) {
                flights.push({ seat, handIndex: next[seat] ?? 0, delay: flights.length * 45 });
                next[seat] = (next[seat] ?? 0) + 1;
            }
            remaining[seat] = (remaining[seat] ?? 0) - packet;
        }
    }
    return flights;
}
