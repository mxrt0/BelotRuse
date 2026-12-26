import { apiBase } from "./apiBase.ts";
import type { GameKind } from "./stats.ts";

export interface ChallengeProgress { progress: number; completed: boolean; streak: number; bestStreak: number }
/** GET /api/challenge: today's goal, the same for everyone, and how far the signed-in player is (null for guests). */
export interface DailyChallenge { id: string; game: GameKind | null; target: number; serverTime: string; endsAt: string; you: ChallengeProgress | null }

/** Same ids as ChallengeRules in Challenges.cs; tests/challenges.test.mjs compares them. */
export const challengeTexts: Record<string, string> = {
    "belote-win": "Спечели игра на белот",
    "santase-closed": "Спечели раздаване на сантасе, в което ти затваряш",
    "two-games": "Завърши 2 игри, които и да са",
    "poker-final": "Стигни до последните двама на покер маса с поне 3 играчи",
    "belote-points": "Събери поне 100 точки в игра на белот",
    "santase-win": "Спечели игра на сантасе",
    "any-win": "Спечели една игра, която и да е",
    "belote-game": "Изиграй игра на белот докрай",
    "poker-win": "Спечели на покер маса",
    "santase-two": "Завърши 2 игри на сантасе"
};

export const dayCount = (days: number) => `${days} ${days === 1 ? "ден" : "дни"}`;

/** The line under the goal: the streak, or nothing when there is none to show. */
export function challengeNote(challenge: DailyChallenge): string {
    const you = challenge.you;
    if (!you) return "Влез, за да пазиш серията си.";
    if (you.completed) return you.streak > 1 ? `Серия: ${dayCount(you.streak)}` : "Готово за днес";
    return you.streak > 0 ? `Серия: ${dayCount(you.streak)}` : "";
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
