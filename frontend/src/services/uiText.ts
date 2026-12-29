// Labels that appear on more than one screen, so both games and the home page name each action the same way.
import { t } from "./i18n.ts";
export const labels = {
    quickGame: t("Бърза игра"),
    playWithFriends: t("Игра с приятели"),
    createRoom: t("Създай маса"),
    join: t("Влез"),
    name: t("Име"),
    allGames: t("Всички игри"),
    rules: t("Правила"),
    fillWithBots: t("Запълни с ботове"),
    roomSettings: t("Настройки на масата"),
    startGame: t("Започни игра"),
    needName: t("Въведи име, за да продължиш."),
    startedWithoutYou: t("Реваншът започна без теб. За да се върнеш, излез и влез отново с кода."),
    needCode: t("Кодът е 6 знака.")
} as const;
