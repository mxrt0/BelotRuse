// Mirrors RematchView in backend/BelotRuse.Api/Rooms/Rematch.cs.
import { t } from "./i18n.ts";

export interface RematchView {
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
