import { apiBase } from "./apiBase.ts";
import type { GameKind } from "./stats.ts";
import { t } from "./i18n.ts";

export interface ChallengeProgress { progress: number; completed: boolean; streak: number; bestStreak: number }
/** GET /api/challenge: today's goal, the same for everyone, and how far the signed-in player is (null for guests). */
export interface DailyChallenge { id: string; game: GameKind | null; target: number; serverTime: string; endsAt: string; you: ChallengeProgress | null }

/** Same ids as ChallengeRules in Challenges.cs; tests/challenges.test.mjs compares them. */
export const challengeTexts: Record<string, string> = {
    "belote-win": t("Спечели игра на белот"),
    "santase-closed": t("Затвори и спечели раздаване на сантасе"),
    "two-games": t("Завърши 2 игри по избор"),
    "poker-final": t("Остани сред последните двама в покер игра с поне 3 играчи"),
    "belote-points": t("Събери поне 100 точки в игра на белот"),
    "santase-win": t("Спечели игра на сантасе"),
    "any-win": t("Спечели една игра по избор"),
    "belote-game": t("Завърши игра на белот"),
    "poker-win": t("Спечели покер игра"),
    "santase-two": t("Завърши 2 игри на сантасе")
};

export const dayCount = (days: number) => `${days} ${days === 1 ? t("ден") : t("дни")}`;

/** The line under the goal: the streak, or nothing when there is none to show. */
export function challengeNote(challenge: DailyChallenge): string {
    const you = challenge.you;
    if (!you) return t("Влез, за да пазиш серията си.");
    if (you.completed) return you.streak > 1 ? t("Серия: {dayCount}", { dayCount: dayCount(you.streak) }) : t("Готово за днес");
    return you.streak > 0 ? t("Серия: {dayCount}", { dayCount: dayCount(you.streak) }) : "";
}

/** Never throws; null when it can't be loaded or this server has no challenges. */
export async function loadChallenge(accessToken: string | null): Promise<DailyChallenge | null> {
    try {
        const response = await fetch(`${apiBase}/api/challenge`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
        const challenge = response.ok ? await response.json() as DailyChallenge : null;
        return challenge && challenge.id in challengeTexts ? challenge : null;
    } catch {
        return null;
    }
}
