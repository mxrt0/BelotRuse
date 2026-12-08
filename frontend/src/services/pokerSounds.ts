import type { PokerSnapshot } from "../types/poker.ts";
import { playCardSound, playCheckSound, playChipSound, playCollectSound, playFoldSound, playTurnChime, playWinSound, vibrate } from "./sound.ts";

export type PokerSoundEvent =
    | { kind: "deal" }
    | { kind: "board"; count: number }
    | { kind: "chips"; seat: number }
    | { kind: "allIn"; seat: number }
    | { kind: "check"; seat: number }
    | { kind: "fold"; seat: number }
    | { kind: "win" }
    | { kind: "collect" }
    | { kind: "yourTurn" };

const finished = (snapshot: PokerSnapshot) => snapshot.phase === "Results" || snapshot.phase === "Complete";

// Works out what happened at the table between two snapshots so each change plays once.
// Snapshots can skip steps (a call that closes a street arrives together with the next card),
// so chips are read from stacks rather than round bets, which reset when a street ends.
export function pokerSoundEvents(previous: PokerSnapshot | null, next: PokerSnapshot): PokerSoundEvent[] {
    if (!previous || previous.code !== next.code || previous.yourSeat !== next.yourSeat
        || next.version <= previous.version || next.handNumber < previous.handNumber) return [];
    if (next.phase === "Lobby") return [];

    const events: PokerSoundEvent[] = [];
    const newHand = next.handNumber > previous.handNumber;
    const boardGrew = !newHand && next.board.length > previous.board.length;

    if (newHand) events.push({ kind: "deal" });
    else {
        for (const player of next.players) {
            const before = previous.players.find(candidate => candidate.seat === player.seat);
            if (!before) continue;
            if (player.folded && !before.folded) events.push({ kind: "fold", seat: player.seat });
            else if (player.chips < before.chips)
                events.push({ kind: player.chips === 0 ? "allIn" : "chips", seat: player.seat });
            else if (before.seat === previous.actorSeat && player.lastAction === "Check" && player.chips === before.chips
                && (next.actorSeat !== player.seat || boardGrew))
                events.push({ kind: "check", seat: player.seat });
        }
    }
    if (boardGrew) events.push({ kind: "board", count: next.board.length - previous.board.length });
    else if (newHand && next.board.length) events.push({ kind: "board", count: next.board.length });

    if (finished(next) && (!finished(previous) || newHand) && next.potResults.length)
        events.push({ kind: next.potResults.some(pot => pot.winnerSeats.includes(next.yourSeat)) ? "win" : "collect" });
    else if (!finished(next) && next.actorSeat === next.yourSeat
        && (previous.actorSeat !== next.yourSeat || newHand || boardGrew))
        events.push({ kind: "yourTurn" });
    return events;
}

const stagger = 120;

// Plays a batch in table order: actions first, then new board cards, then the result or your turn.
export function playPokerSounds(events: PokerSoundEvent[]): void {
    let delay = 0;
    const later = (play: () => void, wait: number) => {
        if (wait <= 0) play();
        else window.setTimeout(play, wait);
    };
    for (const event of events) {
        switch (event.kind) {
            case "deal":
                later(playCardSound, delay);
                later(playCardSound, delay + stagger);
                delay += stagger * 2;
                break;
            case "chips": later(() => playChipSound(), delay); delay += stagger; break;
            case "allIn": later(() => playChipSound(true), delay); delay += stagger * 3; break;
            case "check": later(playCheckSound, delay); delay += stagger * 2; break;
            case "fold": later(playFoldSound, delay); delay += stagger; break;
            case "board":
                for (let card = 0; card < event.count; card++) later(playCardSound, delay + stagger + card * stagger);
                delay += stagger * (event.count + 1);
                break;
            case "win": later(playWinSound, delay + stagger); break;
            case "collect": later(playCollectSound, delay + stagger); break;
            case "yourTurn":
                later(playTurnChime, delay);
                vibrate([60, 40, 60]);
                break;
        }
    }
}
