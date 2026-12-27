import { brand } from "./brand.ts";
import { cupGameNames, cupTitles, placeNames, shareText } from "./cups.ts";
import type { CupGame, CupRow } from "./cups.ts";
import { language, t } from "./i18n.ts";

const medal = ["#e5be78", "#e5be78", "#c9d1d6", "#c08a5b"];

/** A 1200×630 picture of a cup result, like the site's share image. Null where canvas isn't available. */
async function resultImage(game: CupGame, row: Pick<CupRow, "place" | "points" | "wins" | "games">): Promise<Blob | null> {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const context = canvas.getContext("2d");
    if (!context) return null;

    const felt = context.createRadialGradient(600, 0, 40, 600, 0, 900);
    felt.addColorStop(0, "#1f4a39");
    felt.addColorStop(1, "#0b1413");
    context.fillStyle = felt;
    context.fillRect(0, 0, 1200, 630);
    context.strokeStyle = "rgba(229,190,120,0.35)";
    context.lineWidth = 3;
    context.strokeRect(36, 36, 1128, 558);

    context.textAlign = "center";
    context.fillStyle = "#e5be78";
    context.font = "600 40px system-ui, sans-serif";
    context.fillText(`${cupTitles[game]} · ${cupGameNames[game]}`, 600, 130);

    const color = medal[row.place] ?? "#f6f4eb";
    context.fillStyle = color;
    context.font = "700 150px system-ui, sans-serif";
    context.fillText(row.place <= 3 ? placeNames[row.place] : t("{place}. място", { place: row.place }), 600, 320);

    context.fillStyle = "#f6f4eb";
    context.font = "500 46px system-ui, sans-serif";
    context.fillText(t("{points} точки · {wins} {word} от {games} {word2}", { points: row.points, wins: row.wins, word: row.wins === 1 ? t("победа") : t("победи"), games: row.games, word2: row.games === 1 ? t("игра") : t("игри") }), 600, 410);

    context.fillStyle = "#8fa197";
    context.font = "600 38px system-ui, sans-serif";
    context.fillText(brand.name, 600, 530);

    return await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
}

export interface PreparedShare {
    data: ShareData;
    copy: string;
}

/**
 * Builds what a share sends, ahead of the tap: phones open the share sheet only straight from a tap,
 * so drawing the picture can't wait until then. The picture goes where the share sheet takes files.
 */
export async function prepareCupShare(game: CupGame, row: Pick<CupRow, "place" | "points" | "wins" | "games">): Promise<PreparedShare> {
    const url = `${location.origin}${location.pathname}#/cups`;
    const text = shareText(game, row, brand.name);
    const image = typeof navigator.share === "function" ? await resultImage(game, row).catch(() => null) : null;
    const file = image ? new File([image], language === "en" ? "tournament.png" : "kupa.png", { type: "image/png" }) : null;
    const data: ShareData = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text} ${url}` } : { text, url };
    return { data, copy: `${text} ${url}` };
}

/** Opens the share sheet, or copies the text where there is none. Call it straight from the tap. */
export async function shareCupResult(prepared: PreparedShare): Promise<"shared" | "copied" | "failed"> {
    try {
        if (typeof navigator.share === "function") {
            await navigator.share(prepared.data);
            return "shared";
        }
        await navigator.clipboard.writeText(prepared.copy);
        return "copied";
    } catch (error) {
        // Closing the share sheet isn't a failure.
        return error instanceof DOMException && error.name === "AbortError" ? "shared" : "failed";
    }
}
