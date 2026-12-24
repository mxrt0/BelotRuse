import type { PlayerStats } from "./stats";

export type AchievementIcon = "spade" | "crown" | "chip" | "66" | "cards" | "medal";
export interface Achievement { id: string; title: string; text: string; icon: AchievementIcon; value: number; goal: number }

/**
 * Goals counted from the profile's own numbers (games without bots) and its cup places; nothing extra is stored.
 * A goal is reached when value === goal.
 */
export function achievements(stats: PlayerStats, cupPlaces: number): Achievement[] {
    const santase = stats.santase ?? { played: 0, wins: 0 };
    const played = stats.belote.played + stats.poker.played + santase.played;
    const wins = stats.belote.wins + stats.poker.wins + santase.wins;
    const goal = (id: string, title: string, text: string, icon: AchievementIcon, value: number, target: number): Achievement =>
        ({ id, title, text, icon, value: Math.min(value, target), goal: target });
    return [
        goal("first-win", "Първа победа", "Спечели игра без ботове", "spade", wins, 1),
        goal("belote", "Белот крал", "Спечели 25 игри на белот", "crown", stats.belote.wins, 25),
        goal("poker", "Покер шампион", "Завърши първи в 10 турнира", "chip", stats.poker.wins, 10),
        goal("santase", "Майстор на 66", "Спечели 25 игри на сантасе", "66", santase.wins, 25),
        goal("regular", "Редовен играч", "Изиграй 100 игри без ботове", "cards", played, 100),
        goal("cup", "Медалист", "Влез в топ 3 на седмична купа", "medal", cupPlaces, 1)
    ];
}
