// Betting amounts are "raise to" totals for this round, as the server expects.

export interface BetLimits {
    minimum: number;
    maximum: number;
    smallBlind: number;
}

// Tap-to-add chips in round steps of the small blind: 5 → +5 +10 +25 +50, 25 → +25 +50 +125 +250.
export function betChips(smallBlind: number): number[] {
    const unit = Math.max(1, smallBlind);
    return [1, 2, 5, 10].map(factor => unit * factor);
}

// Keeps a bet inside the legal range and on a multiple of the small blind,
// except the legal minimum and the all-in, which are always allowed as they are.
export function clampBet(amount: number, { minimum, maximum, smallBlind }: BetLimits): number {
    if (!Number.isFinite(amount) || amount <= minimum) return minimum;
    if (amount >= maximum) return maximum;
    const unit = Math.max(1, smallBlind);
    const rounded = Math.round(amount / unit) * unit;
    return Math.min(maximum, Math.max(minimum, rounded));
}

// A pot-sized raise: call first, then raise by what the pot would hold after the call.
export function potBet(fraction: number, pot: number, toCall: number, yourBet: number, limits: BetLimits): number {
    const target = yourBet + toCall + (pot + toCall) * fraction;
    return clampBet(target, limits);
}

export function stepBet(amount: number, direction: 1 | -1, limits: BetLimits): number {
    const unit = Math.max(1, limits.smallBlind);
    if (direction < 0 && amount >= limits.maximum && limits.maximum > limits.minimum) {
        // Stepping down from all-in lands on the nearest round amount below it.
        return clampBet(Math.floor((limits.maximum - 1) / unit) * unit, limits);
    }
    const next = direction > 0 ? Math.floor(amount / unit) * unit + unit : Math.ceil(amount / unit) * unit - unit;
    return clampBet(next, limits);
}
