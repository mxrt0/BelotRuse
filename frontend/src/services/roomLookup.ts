import { apiBase } from "./apiBase.ts";
import type { GameSection } from "./siteNav.ts";
import type { PublicRoom } from "./publicRooms.ts";
import { fromServer, t } from "./i18n.ts";

export interface RoomFound { game: GameSection | null; error: string | null }

type Fetch = (input: string) => Promise<Pick<Response, "ok" | "status" | "json">>;

const games: readonly GameSection[] = ["belote", "poker", "santase"];

/** Which game a table code belongs to (GET /api/rooms/{code}), with a Bulgarian reason when there's none. */
export async function findRoom(code: string, fetcher: Fetch = input => fetch(input)): Promise<RoomFound> {
    try {
        const response = await fetcher(`${apiBase}/api/rooms/${encodeURIComponent(code)}`);
        if (response.status === 404) return { game: null, error: t("Няма маса с този код. Провери го и опитай пак.") };
        if (response.status === 429) return { game: null, error: t("Твърде много опити. Изчакай минута.") };
        if (!response.ok) return { game: null, error: t("Сървърът не отговори. Опитай пак.") };
        const body = await response.json() as { game?: string };
        return games.includes(body.game as GameSection)
            ? { game: body.game as GameSection, error: null }
            : { game: null, error: t("Сървърът не отговори. Опитай пак.") };
    } catch {
        return { game: null, error: t("Няма връзка със сървъра. Опитай пак.") };
    }
}

/** Every game's public tables (GET /api/rooms/public), or null when the server didn't answer. */
export type PublicTables = Record<GameSection, PublicRoom[]>;

export async function loadPublicTables(fetcher: Fetch = input => fetch(input)): Promise<PublicTables | null> {
    try {
        const response = await fetcher(`${apiBase}/api/rooms/public`);
        if (!response.ok) return null;
        const body = fromServer(await response.json() as Partial<PublicTables>);
        return { belote: body.belote ?? [], poker: body.poker ?? [], santase: body.santase ?? [] };
    } catch {
        return null;
    }
}
