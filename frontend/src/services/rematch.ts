// Mirrors RematchView in backend/BelotRuse.Api/Rooms/Rematch.cs.
import { t } from "./i18n.ts";

export interface RematchView {
    /** Seconds until a quick game's offer runs out; null when it stays open. */
    secondsLeft?: number | null;
    /** The host has waited long enough to start without whoever has not answered. */
    canStartWithout?: boolean;
    /** The seats that want to play again. */
    agreed: string[];
    /** How many people have to agree; bots always do. */
    needed: number;
}

/** "2 от 3 искат реванш"; empty while nobody has asked or when nobody else has to agree. */
export function rematchText({ agreed, needed }: RematchView): string {
    if (!agreed.length || needed < 2) return "";
    return t("{length} от {needed} {word} реванш", { length: agreed.length, needed, word: agreed.length === 1 ? t("иска") : t("искат") });
}
