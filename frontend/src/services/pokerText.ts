// The poker server answers in English; players see these messages in Bulgarian.
const messages: Record<string, string> = {
    "The server is full.": "Сървърът е пълен. Опитай по-късно.",
    "Poker room not found.": "Няма покер маса с този код.",
    "This room has too many spectators.": "Масата вече има твърде много зрители.",
    "Invalid poker session.": "Сесията изтече. Влез отново на масата.",
    "The game has already started.": "Играта вече е започнала.",
    "The room is full.": "Масата е пълна.",
    "Settings can only be changed before the game.": "Настройките се сменят само преди играта.",
    "Starting chips must be between 100 and 1,000,000; the small blind cannot exceed a quarter of the stack.":
        "Началните чипове са между 100 и 1 000 000, а small blind е най-много една четвърт от тях.",
    "At least two connected players are required.": "Нужни са поне двама свързани играчи.",
    "Seats can only be removed before the game.": "Местата се освобождават само преди играта.",
    "Only offline players can be removed.": "Можеш да премахнеш само играч, който е офлайн.",
    "That seat is taken by a player.": "Мястото е заето от играч.",
    "Your turn has timed out.": "Времето за ход изтече.",
    "The game has not started.": "Играта още не е започнала.",
    "The game is not over yet.": "Играта още не е свършила.",
    "Only the host can add or remove bots.": "Само домакинът добавя и маха ботове.",
    "Bots are chosen before the game starts.": "Ботовете се избират преди играта.",
    "You are not in a poker room.": "Не си на покер маса.",
    "Only the host can do this.": "Само домакинът може да направи това.",
    "You are already in a poker room.": "Вече си на покер маса.",
    "Enter a name up to 24 characters.": "Въведи име до 24 знака.",
    "It is not your turn.": "Не си на ход.",
    "You must call or fold.": "Избери Call или Fold.",
    "You can check.": "Няма какво да плащаш. Избери Check.",
    "Invalid raise.": "Невалиден залог.",
    "Invalid action.": "Невалиден ход.",
    "Please choose a different name.": "Избери друго име.",
    "Please choose a different room name.": "Избери друго име за масата.",
    "Room names can have at most 30 characters.": "Името на масата е до 30 знака.",
    "Unknown poker variant.": "Непознат вариант на покера."
};

export function pokerErrorText(message: string): string {
    return messages[message.trim()] ?? message;
}
