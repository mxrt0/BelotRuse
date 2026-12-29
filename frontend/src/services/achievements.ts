import type { GameKind } from "./stats";
import { t } from "./i18n.ts";

export type AchievementIcon = "spade" | "crown" | "chip" | "66" | "cards" | "medal" | "star" | "flame" | "times" | "lock";

/** One achievement from GET /api/profile/achievements. The server counts them; only the words and pictures are here. */
export interface AchievementProgress { id: string; game: GameKind | null; target: number; progress: number; earnedAt: string | null }
export interface AchievementText { title: string; text: string; icon: AchievementIcon }

/** Same ids as AchievementRules in Achievements.cs; tests/achievements.test.mjs compares them. */
export const achievementTexts: Record<string, AchievementText> = {
    "first-game": { title: t("Първи стъпки"), text: t("Завърши една игра, дори с ботове"), icon: "cards" },
    "first-win": { title: t("Първа победа"), text: t("Спечели игра"), icon: "spade" },
    "streak": { title: t("Във вихъра"), text: t("Спечели 5 игри поред"), icon: "flame" },
    "regular": { title: t("Редовен играч"), text: t("Изиграй 100 игри"), icon: "cards" },
    "cup": { title: t("Медалист"), text: t("Завърши седмичен турнир сред първите трима"), icon: "medal" },
    "cup-winner": { title: t("Победител в турнир"), text: t("Спечели седмичен турнир"), icon: "medal" },
    "daily-7": { title: t("Седмица поред"), text: t("Изпълни предизвикателството на деня 7 дни поред"), icon: "flame" },
    "daily-30": { title: t("Месец поред"), text: t("Изпълни предизвикателството на деня 30 дни поред"), icon: "star" },
    "belote-10": { title: t("Добър на белот"), text: t("Спечели 10 игри на белот"), icon: "spade" },
    "belote-100": { title: t("Белот крал"), text: t("Спечели 100 игри на белот"), icon: "crown" },
    "belote-capot": { title: t("Капо!"), text: t("Вземете всички ръце в едно раздаване"), icon: "star" },
    "belote-doubled": { title: t("На контра"), text: t("Спечелете 5 раздавания на контра или реконтра"), icon: "times" },
    "belote-rout": { title: t("Разгром"), text: t("Спечели игра на белот, в която противниците имат под 50 точки"), icon: "flame" },
    "poker-1": { title: t("Последният на масата"), text: t("Спечели покер турнир"), icon: "chip" },
    "poker-10": { title: t("Покер шампион"), text: t("Спечели 10 покер турнира"), icon: "crown" },
    "poker-table": { title: t("Пълна маса"), text: t("Спечели турнир с шестима играчи"), icon: "star" },
    "poker-hand": { title: t("Силна ръка"), text: t("Спечели showdown с Four of a kind или по-силна комбинация"), icon: "cards" },
    "santase-10": { title: t("Добър на 66"), text: t("Спечели 10 игри на сантасе"), icon: "66" },
    "santase-50": { title: t("Майстор на 66"), text: t("Спечели 50 игри на сантасе"), icon: "crown" },
    "santase-closed": { title: t("Затворено!"), text: t("Спечели 10 раздавания на сантасе, след като затвориш"), icon: "lock" },
    "santase-shutout": { title: t("На сухо"), text: t("Спечели игра на сантасе с 0 точки за противника"), icon: "star" }
};

/** Earned ones first, latest on top; then the closest to done. Ids this version has no words for are left out. */
export function orderAchievements(list: AchievementProgress[]): AchievementProgress[] {
    const share = (item: AchievementProgress) => item.progress / item.target;
    return list.filter(item => item.id in achievementTexts).sort((a, b) =>
        a.earnedAt && b.earnedAt ? b.earnedAt.localeCompare(a.earnedAt) : a.earnedAt ? -1 : b.earnedAt ? 1 : share(b) - share(a));
}

/** The ones a player is closest to after a game of this kind: started, not earned, and countable. */
export function closestAchievements(list: AchievementProgress[], game: GameKind, count: number): AchievementProgress[] {
    return orderAchievements(list.filter(item => !item.earnedAt && item.target > 1 && item.progress > 0 && (!item.game || item.game === game))).slice(0, count);
}
