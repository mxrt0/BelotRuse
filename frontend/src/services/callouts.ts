import type { PlayerCallout } from "../types/game";

const contracts: Record<string, string> = {
    Clubs: "♣ Clubs", Diamonds: "♦ Diamonds", Hearts: "♥ Hearts", Spades: "♠ Spades",
    NoTrump: "No trump", AllTrump: "All trump"
};

export function calloutText(call: PlayerCallout): string | null {
    switch (call.kind) {
        case "Bid": return call.contract ? contracts[call.contract] ?? null : null;
        case "Pass": return "Pass";
        case "Contra": return "Contra!";
        case "Recontra": return "Recontra!";
        case "Belote": return "Belote!";
        case "FourOfAKind": return "Four of a kind!";
        case "Sequence": {
            const name = call.cardCount === 3 ? "Tierce" : call.cardCount === 4 ? "Quarte" : "Quint";
            const suit = call.contract ? contracts[call.contract]?.split(" ")[0] : null;
            return `${suit ? suit + " " : ""}${name}!`;
        }
        default: return null;
    }
}
