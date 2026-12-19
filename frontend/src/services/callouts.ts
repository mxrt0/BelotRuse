import type { PlayerCallout, VisibleCallout } from "../types/game";

export const tableEmojis = [
    { id: "Smile", text: "😊", label: "Усмивка" },
    { id: "Laugh", text: "😂", label: "Смях" },
    { id: "Surprise", text: "😮", label: "Изненада" },
    { id: "Applause", text: "👏", label: "Аплодисменти" },
    { id: "Snore", text: "😴", label: "Хъркане" },
    { id: "Rage", text: "😡", label: "Яд" },
    { id: "GoldTooth", text: "😁", label: "Златен зъб" },
    { id: "ThumbsUp", text: "👍", label: "Палец нагоре" },
    { id: "Cry", text: "😢", label: "Плач" },
    // The premium pack: the server lets only premium seats send these (TableReactions.Premium).
    { id: "Crown", text: "👑", label: "Корона", premium: true },
    { id: "Fire", text: "🔥", label: "Огън", premium: true },
    { id: "Rocket", text: "🚀", label: "Ракета", premium: true },
    { id: "Heart", text: "❤️", label: "Сърце", premium: true }
] as const;

export const quickChats = [
    { id: "OhMy", text: "Майко мила!", label: "Майко мила!" },
    { id: "Bravo", text: "Браво, колега!", label: "Браво, колега!" },
    { id: "Thanks", text: "Благодаря!", label: "Благодаря!" },
    { id: "KeepItUp", text: "Само така!", label: "Само така!" },
    { id: "WellPlayed", text: "Добре изиграно!", label: "Добре изиграно!" },
    { id: "Almost", text: "За малко!", label: "За малко!" },
    { id: "Brave", text: "Пашата обича смелите!", label: "Пашата обича смелите!" },
    { id: "RunBot", text: "Пускай бота и бягай!", label: "Пускай бота и бягай!" },
    { id: "Balright", text: "Balright!", label: "Balright!" },
    { id: "Sorry", text: "Извинявай!", label: "Извинявай!" },
    { id: "LearnRules", text: "Научи правилата!", label: "Научи правилата!" },
    { id: "Ok", text: "ОК", label: "ОК" },
    { id: "Kidding", text: "Шегуваш ли се?", label: "Шегуваш ли се?" }
] as const;

export type TableReaction = typeof tableEmojis[number]["id"] | typeof quickChats[number]["id"];

export const announcementKinds = ["Sequence", "FourOfAKind", "Belote"];
const bidKinds = ["Bid", "Pass", "Contra", "Recontra"];

/**
 * The bubbles after a new callout. A seat's new call replaces its previous call of the same sort (a reaction
 * replaces a reaction, a bid a bid, announcements gather), and a bid also hides that seat's emote or quick chat,
 * so the bid reads on its own.
 */
export function addCallout(previous: VisibleCallout[], next: VisibleCallout, limit = 12): VisibleCallout[] {
    const sameSeat = (item: VisibleCallout) => item.seat === next.seat && item.roomCode === next.roomCode;
    const isReaction = next.kind === "Reaction";
    return [
        ...previous.filter(item => !sameSeat(item) || (
            (item.kind === "Reaction") !== isReaction &&
            !(item.kind === "Reaction" && bidKinds.includes(next.kind))) ||
            (announcementKinds.includes(next.kind) && announcementKinds.includes(item.kind))),
        next
    ].slice(-limit);
}

export function declarationName(isCarre: boolean, cardCount?: number | null) {
    return isCarre ? "Каре" : cardCount === 3 ? "Терца" : cardCount === 4 ? "50" : "100";
}

const contracts: Record<string, string> = {
    Clubs: "♣ Спатия", Diamonds: "♦ Каро", Hearts: "♥ Купа", Spades: "♠ Пика",
    NoTrump: "Без коз", AllTrump: "Всичко коз"
};

export function isSuitContract(contract: string | null | undefined): contract is "Clubs" | "Diamonds" | "Hearts" | "Spades" {
    return contract === "Clubs" || contract === "Diamonds" || contract === "Hearts" || contract === "Spades";
}

export function calloutText(call: PlayerCallout): string | null {
    switch (call.kind) {
        case "Reaction": return [...tableEmojis, ...quickChats].find(reaction => reaction.id === call.reaction)?.label ?? null;
        case "Bid": return call.contract ? contracts[call.contract] ?? null : null;
        case "Pass": return "Пас";
        case "Contra": return "Контра!";
        case "Recontra": return "Реконтра!";
        case "Belote": return "Белот";
        case "FourOfAKind": return declarationName(true);
        case "Sequence": return declarationName(false, call.cardCount);
        default: return null;
    }
}
