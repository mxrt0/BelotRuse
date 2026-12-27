import type { PlayerCallout, VisibleCallout } from "../types/game";
import { t } from "./i18n.ts";

export const tableEmojis = [
    { id: "Smile", text: "😊", label: t("Усмивка") },
    { id: "Laugh", text: "😂", label: t("Смях") },
    { id: "Surprise", text: "😮", label: t("Изненада") },
    { id: "Applause", text: "👏", label: t("Аплодисменти") },
    { id: "Snore", text: "😴", label: t("Хъркане") },
    { id: "Rage", text: "😡", label: t("Яд") },
    { id: "GoldTooth", text: "😁", label: t("Златен зъб") },
    { id: "ThumbsUp", text: "👍", label: t("Палец нагоре") },
    { id: "Cry", text: "😢", label: t("Плач") },
    // The premium pack: the server lets only premium seats send these (TableReactions.Premium).
    { id: "Crown", text: "👑", label: t("Корона"), premium: true },
    { id: "Fire", text: "🔥", label: t("Огън"), premium: true },
    { id: "Rocket", text: "🚀", label: t("Ракета"), premium: true },
    { id: "Heart", text: "❤️", label: t("Сърце"), premium: true }
] as const;

export const quickChats = [
    { id: "OhMy", text: t("Майко мила!"), label: t("Майко мила!") },
    { id: "Bravo", text: t("Браво, колега!"), label: t("Браво, колега!") },
    { id: "Thanks", text: t("Благодаря!"), label: t("Благодаря!") },
    { id: "KeepItUp", text: t("Само така!"), label: t("Само така!") },
    { id: "WellPlayed", text: t("Добре изиграно!"), label: t("Добре изиграно!") },
    { id: "Almost", text: t("За малко!"), label: t("За малко!") },
    { id: "Brave", text: t("Пашата обича смелите!"), label: t("Пашата обича смелите!") },
    { id: "RunBot", text: t("Пускай бота и бягай!"), label: t("Пускай бота и бягай!") },
    { id: "Balright", text: "Balright!", label: "Balright!" },
    { id: "Sorry", text: t("Извинявай!"), label: t("Извинявай!") },
    { id: "LearnRules", text: t("Научи правилата!"), label: t("Научи правилата!") },
    { id: "Ok", text: t("ОК"), label: t("ОК") },
    { id: "Kidding", text: t("Шегуваш ли се?"), label: t("Шегуваш ли се?") }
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
    return isCarre ? t("Каре") : cardCount === 3 ? t("Терца") : cardCount === 4 ? "50" : "100";
}

const contracts: Record<string, string> = {
    Clubs: t("♣ Спатия"), Diamonds: t("♦ Каро"), Hearts: t("♥ Купа"), Spades: t("♠ Пика"),
    NoTrump: t("Без коз"), AllTrump: t("Всичко коз")
};

export function isSuitContract(contract: string | null | undefined): contract is "Clubs" | "Diamonds" | "Hearts" | "Spades" {
    return contract === "Clubs" || contract === "Diamonds" || contract === "Hearts" || contract === "Spades";
}

export function calloutText(call: PlayerCallout): string | null {
    switch (call.kind) {
        case "Reaction": return [...tableEmojis, ...quickChats].find(reaction => reaction.id === call.reaction)?.label ?? null;
        case "Bid": return call.contract ? contracts[call.contract] ?? null : null;
        case "Pass": return t("Пас");
        case "Contra": return t("Контра!");
        case "Recontra": return t("Реконтра!");
        case "Belote": return t("Белот");
        case "FourOfAKind": return declarationName(true);
        case "Sequence": return declarationName(false, call.cardCount);
        default: return null;
    }
}
