import type { RoomSyncSnapshot } from "../types/game";
import { cardName, gameNames } from "./localization.ts";
import { t } from "./i18n.ts";

const order = ["North", "West", "South", "East"];
const bids: Record<string, string> = { Pass: t("Пас"), Contra: t("Контра"), Recontra: t("Реконтра") };

/**
 * What a screen reader hears at the Belote table: the last bid or card and whose turn it is. Built from the snapshot
 * alone, so it says only what everyone at the table can see.
 */
export function beloteSpeech(state: RoomSyncSnapshot): string {
    const { game, bidding } = state;
    if (!game || game.phase === "Scoring") return "";
    const name = (seat: string) => state.room.players.find(player => player.seat === seat)?.displayName ?? gameNames[seat];
    const yours = !state.isSpectator && game.currentPlayerSeat === state.yourSeat;
    const said: string[] = [];

    if (game.phase === "Bidding" && bidding) {
        const last = order[(order.indexOf(game.currentPlayerSeat) + 3) % 4];
        const bid = bidding.lastActions?.[last];
        if (bid) said.push(`${name(last)}: ${bids[bid.kind] ?? gameNames[bid.contract ?? ""]}.`);
    }
    if (game.phase === "Playing") {
        const trick = state.currentTrick?.plays.length ? state.currentTrick : state.completedTricks.at(-1);
        const play = trick?.plays.at(-1);
        if (play) said.push(`${name(play.seat)}: ${cardName(play.card)}.`);
        else if (bidding?.contract) said.push(t("Играе се {gameNames}.", { gameNames: gameNames[bidding.contract] }));
        if (trick?.winnerSeat) said.push(t("{name} взема ръката.", { name: name(trick.winnerSeat) }));
    }
    said.push(yours ? t("Твой ред е.") : t("На ход е {name}.", { name: name(game.currentPlayerSeat) }));
    return said.join(" ");
}
