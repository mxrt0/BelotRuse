import type { GameKind } from "./stats";

export type AchievementIcon = "spade" | "crown" | "chip" | "66" | "cards" | "medal" | "star" | "flame" | "times" | "lock";

/** One achievement from GET /api/profile/achievements. The server counts them; only the words and pictures are here. */
export interface AchievementProgress { id: string; game: GameKind | null; target: number; progress: number; earnedAt: string | null }
export interface AchievementText { title: string; text: string; icon: AchievementIcon }

/** Same ids as AchievementRules in Achievements.cs; tests/achievements.test.mjs compares them. */
export const achievementTexts: Record<string, AchievementText> = {
    "first-game": { title: "Първи стъпки", text: "Завърши една игра, дори с ботове", icon: "cards" },
    "first-win": { title: "Първа победа", text: "Спечели игра", icon: "spade" },
    "streak": { title: "Във вихъра", text: "Спечели 5 игри поред", icon: "flame" },
    "regular": { title: "Редовен играч", text: "Изиграй 100 игри", icon: "cards" },
    "cup": { title: "Медалист", text: "Завърши седмичен турнир сред първите трима", icon: "medal" },
    "cup-winner": { title: "Победител в турнир", text: "Спечели седмичен турнир", icon: "medal" },
    "daily-7": { title: "Седмица поред", text: "Изпълни предизвикателството на деня 7 дни поред", icon: "flame" },
    "daily-30": { title: "Месец поред", text: "Изпълни предизвикателството на деня 30 дни поред", icon: "star" },
    "belote-10": { title: "Добър на белот", text: "Спечели 10 игри на белот", icon: "spade" },
    "belote-100": { title: "Белот крал", text: "Спечели 100 игри на белот", icon: "crown" },
    "belote-capot": { title: "Капо!", text: "Вземете всички ръце в едно раздаване", icon: "star" },
    "belote-doubled": { title: "На контра", text: "Спечелете 5 раздавания на контра или реконтра", icon: "times" },
    "belote-rout": { title: "Разгром", text: "Спечели игра на белот, в която противниците имат под 50 точки", icon: "flame" },
    "poker-1": { title: "Последният на масата", text: "Спечели покер турнир", icon: "chip" },
    "poker-10": { title: "Покер шампион", text: "Спечели 10 покер турнира", icon: "crown" },
    "poker-table": { title: "Пълна маса", text: "Спечели турнир с шестима играчи", icon: "star" },
    "poker-hand": { title: "Силна ръка", text: "Спечели showdown с Four of a kind или по-силна комбинация", icon: "cards" },
    "santase-10": { title: "Добър на 66", text: "Спечели 10 игри на сантасе", icon: "66" },
    "santase-50": { title: "Майстор на 66", text: "Спечели 50 игри на сантасе", icon: "crown" },
    "santase-closed": { title: "Затворено!", text: "Спечели 10 раздавания на сантасе, след като затвориш", icon: "lock" },
    "santase-shutout": { title: "На сухо", text: "Спечели игра на сантасе с 0 точки за противника", icon: "star" }
};

/** Earned ones first, latest on top; then the closest to done. Ids this version has no words for are left out. */
export function orderAchievements(list: AchievementProgress[]): AchievementProgress[] {
    const share = (item: AchievementProgress) => item.progress / item.target;
    return list.filter(item => item.id in achievementTexts).sort((a, b) =>
        a.earnedAt && b.earnedAt ? b.earnedAt.localeCompare(a.earnedAt) : a.earnedAt ? -1 : b.earnedAt ? 1 : share(b) - share(a));
}
