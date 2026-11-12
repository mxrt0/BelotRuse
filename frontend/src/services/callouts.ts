import type { PlayerCallout } from "../types/game";

const contracts: Record<string, string> = {
    Clubs: "♣ Спатия", Diamonds: "♦ Каро", Hearts: "♥ Купа", Spades: "♠ Пика",
    NoTrump: "Без коз", AllTrump: "Всичко коз"
};

export function isSuitContract(contract: string | null | undefined): contract is "Clubs" | "Diamonds" | "Hearts" | "Spades" {
    return contract === "Clubs" || contract === "Diamonds" || contract === "Hearts" || contract === "Spades";
}

export function calloutText(call: PlayerCallout): string | null {
    switch (call.kind) {
        case "Bid": return call.contract ? contracts[call.contract] ?? null : null;
        case "Pass": return "Пас";
        case "Contra": return "Контра!";
        case "Recontra": return "Реконтра!";
        case "Belote": return "Белот";
        case "FourOfAKind": return "Каре";
        case "Sequence": {
            const name = call.cardCount === 3 ? "Терца" : call.cardCount === 4 ? "Кварта" : "Квинта";
            return name;
        }
        default: return null;
    }
}
