import { serverText, t } from "./i18n.ts";
export const cardRankLabels: Record<string, string> = {
    Two: "2", Three: "3", Four: "4", Five: "5", Six: "6",
    Seven: "7", Eight: "8", Nine: "9", Ten: "10", Jack: "J", Queen: "Q", King: "K", Ace: "A"
};

export const gameNames: Record<string, string> = {
    Two: t("Двойка"), Three: t("Тройка"), Four: t("Четворка"), Five: t("Петица"), Six: t("Шестица"),
    Clubs: t("Спатия"), Diamonds: t("Каро"), Hearts: t("Купа"), Spades: t("Пика"),
    NoTrump: t("Без коз"), AllTrump: t("Всичко коз"),
    Seven: t("Седмица"), Eight: t("Осмица"), Nine: t("Деветка"), Ten: t("Десетка"),
    Jack: t("Вале"), Queen: t("Дама"), King: t("Поп"), Ace: t("Асо"),
    North: t("Север"), West: t("Запад"), South: t("Юг"), East: t("Изток")
};

/** "Асо Пика", for screen readers. */
export const cardName = (card: { rank: string; suit: string }) => t("{rank} {suit}", { rank: gameNames[card.rank], suit: gameNames[card.suit] });

const errors: Record<string, string> = {
    "Unknown table reaction.": t("Невалидна реакция."),
    "Reactions are only available at the table.": t("Реакциите са достъпни само по време на игра."),
    "Please wait before sending another reaction.": t("Изчакай малко преди следващата реакция."),
    "Only the host can return everyone to the lobby.": t("Само домакинът може да върне всички в лобито."),
    "The match has not finished.": t("Играта още не е приключила."),
    "Wait for the revealed hands before returning to the lobby.": t("Изчакай, докато картите се покажат."),
    "Invalid lobby seat.": t("Невалидно място."),
    "Teams cannot be changed after the game starts.": t("Отборите не могат да се сменят след началото на играта."),
    "The server has reached its room limit. Try again later.": t("Сървърът е пълен. Опитай отново по-късно."),
    "Too many requests. Please wait before trying again.": t("Твърде много заявки. Изчакай малко."),
    "Room not found.": t("Масата не е намерена."),
    "This room has too many spectators.": t("Масата вече има твърде много зрители."),
    "You are already looking for a game.": t("Вече търсиш игра."),
    "Quick match tables can't be listed.": t("Масите от бърза игра не могат да бъдат публични."),
    "Only the host can change who can find the room.": t("Само домакинът решава дали масата е публична."),
    "Please choose a different name.": t("Избери друго име."),
    "The cup is not open.": t("В момента не се играе турнир."),
    "Please choose a different room name.": t("Избери друго име за масата."),
    "Room names can have at most 30 characters.": t("Името на масата е до 30 знака."),
    "The room is full.": t("Масата е пълна."),
    "Room is full.": t("Масата е пълна."),
    "This room is full.": t("Масата е пълна."),
    "It is not this player's turn.": t("Не си на ход."),
    "It is not your turn to cut the deck.": t("Не е твой ред да цепиш."),
    "Your action time has expired.": t("Времето за хода изтече."),
    "The game has already started.": t("Играта вече е започнала."),
    "This game has already started.": t("Играта вече е започнала и няма свободно място."),
    "Only the host can start the game.": t("Само домакинът може да започне играта.")
};

export function localizedError(error: unknown): string {
    const message = (error instanceof Error ? error.message : String(error)).split("HubException:").at(-1)!.trim();
    const ours = /[А-Яа-я]/.test(message) && serverText(message); // bg-only
    if (ours) return ours;
    const match = Object.keys(errors).find(key => message.includes(key));
    return match ? errors[match] : t("Възникна грешка. Опитай отново.");
}
