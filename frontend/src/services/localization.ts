export const cardRankLabels: Record<string, string> = {
    Two: "2", Three: "3", Four: "4", Five: "5", Six: "6",
    Seven: "7", Eight: "8", Nine: "9", Ten: "10", Jack: "J", Queen: "Q", King: "K", Ace: "A"
};

export const gameNames: Record<string, string> = {
    Two: "Двойка", Three: "Тройка", Four: "Четворка", Five: "Петица", Six: "Шестица",
    Clubs: "Спатия", Diamonds: "Каро", Hearts: "Купа", Spades: "Пика",
    NoTrump: "Без коз", AllTrump: "Всичко коз",
    Seven: "Седмица", Eight: "Осмица", Nine: "Деветка", Ten: "Десетка",
    Jack: "Вале", Queen: "Дама", King: "Поп", Ace: "Асо",
    North: "Север", West: "Запад", South: "Юг", East: "Изток"
};

const errors: Record<string, string> = {
    "Unknown table reaction.": "Невалидна реакция.",
    "Reactions are only available at the table.": "Реакциите са достъпни само по време на игра.",
    "Please wait before sending another reaction.": "Изчакай малко преди следващата реакция.",
    "Only the host can return everyone to the lobby.": "Само домакинът може да върне всички в лобито.",
    "The match has not finished.": "Играта още не е приключила.",
    "Wait for the revealed hands before returning to the lobby.": "Изчакай, докато картите се покажат.",
    "Invalid lobby seat.": "Невалидно място.",
    "Teams cannot be changed after the game starts.": "Отборите не могат да се сменят след началото на играта.",
    "The server has reached its room limit. Try again later.": "Сървърът е пълен. Опитай отново по-късно.",
    "Too many requests. Please wait before trying again.": "Твърде много заявки. Изчакай малко.",
    "Room not found.": "Масата не е намерена.",
    "This room has too many spectators.": "Масата вече има твърде много зрители.",
    "You are already looking for a game.": "Вече търсиш игра.",
    "Quick match tables can't be listed.": "Масите от бърза игра не могат да бъдат публични.",
    "Only the host can change who can find the room.": "Само домакинът решава дали масата е публична.",
    "Please choose a different name.": "Избери друго име.",
    "The cup is not open.": "В момента не се играе турнир.",
    "Please choose a different room name.": "Избери друго име за масата.",
    "Room names can have at most 30 characters.": "Името на масата е до 30 знака.",
    "The room is full.": "Масата е пълна.",
    "Room is full.": "Масата е пълна.",
    "This room is full.": "Масата е пълна.",
    "It is not this player's turn.": "Не си на ход.",
    "It is not your turn to cut the deck.": "Не е твой ред да цепиш.",
    "Your action time has expired.": "Времето за хода изтече.",
    "The game has already started.": "Играта вече е започнала.",
    "This game has already started.": "Играта вече е започнала и няма свободно място.",
    "Only the host can start the game.": "Само домакинът може да започне играта."
};

export function localizedError(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    if (/[А-Яа-я]/.test(message)) return message;
    const match = Object.keys(errors).find(key => message.includes(key));
    return match ? errors[match] : "Възникна грешка. Опитай отново.";
}
