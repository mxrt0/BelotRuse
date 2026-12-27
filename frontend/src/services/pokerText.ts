// The poker server answers in English; players see these messages in Bulgarian.
import { t } from "./i18n.ts";
const messages: Record<string, string> = {
    "The server is full.": t("Сървърът е пълен. Опитай по-късно."),
    "Poker room not found.": t("Няма покер маса с този код."),
    "This room has too many spectators.": t("Масата вече има твърде много зрители."),
    "Invalid poker session.": t("Сесията изтече. Влез отново на масата."),
    "The game has already started.": t("Играта вече е започнала."),
    "The room is full.": t("Масата е пълна."),
    "Settings can only be changed before the game.": t("Настройките се сменят само преди играта."),
    "Starting chips must be between 100 and 1,000,000; the small blind cannot exceed a quarter of the stack.":
        t("Началните чипове са между 100 и 1 000 000, а small blind е най-много една четвърт от тях."),
    "At least two connected players are required.": t("Нужни са поне двама свързани играчи."),
    "Seats can only be removed before the game.": t("Местата се освобождават само преди играта."),
    "Only offline players can be removed.": t("Можеш да премахнеш само играч, който е офлайн."),
    "That seat is taken by a player.": t("Мястото е заето от играч."),
    "Your turn has timed out.": t("Времето за ход изтече."),
    "The game has not started.": t("Играта още не е започнала."),
    "The game is not over yet.": t("Играта още не е свършила."),
    "Only the host can add or remove bots.": t("Само домакинът добавя и маха ботове."),
    "Bots are chosen before the game starts.": t("Ботовете се избират преди играта."),
    "You are not in a poker room.": t("Не си на покер маса."),
    "Only the host can do this.": t("Само домакинът може да направи това."),
    "You are already in a poker room.": t("Вече си на покер маса."),
    "Enter a name up to 24 characters.": t("Въведи име до 24 знака."),
    "It is not your turn.": t("Не си на ход."),
    "You must call or fold.": t("Избери Call или Fold."),
    "You can check.": t("Няма какво да плащаш. Избери Check."),
    "Invalid raise.": t("Невалиден залог."),
    "Invalid action.": t("Невалиден ход."),
    "Please choose a different name.": t("Избери друго име."),
    "Please choose a different room name.": t("Избери друго име за масата."),
    "Room names can have at most 30 characters.": t("Името на масата е до 30 знака."),
    "Unknown poker variant.": t("Непознат вариант на покера.")
};

export function pokerErrorText(message: string): string {
    return messages[message.trim()] ?? message;
}
