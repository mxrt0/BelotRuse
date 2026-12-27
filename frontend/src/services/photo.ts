// Turns a chosen picture into the small square photo the server stores: centre-cropped,
// 256×256, WebP where the browser can encode it and JPEG otherwise.
import { t } from "./i18n.ts";

export const photoSize = 256;
const maxInputBytes = 20 * 1024 * 1024;

export interface PreparedPhoto {
    blob: Blob;
    /** A data: URL of the same image, for the preview. */
    preview: string;
}

/** The centred square to cut from a width×height picture. */
export function squareCrop(width: number, height: number): { x: number; y: number; size: number } {
    const size = Math.min(width, height);
    return { x: Math.round((width - size) / 2), y: Math.round((height - size) / 2), size };
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
    if (!file.type.startsWith("image/")) throw new Error(t("Избери снимка."));
    if (file.size > maxInputBytes) throw new Error(t("Снимката е твърде голяма (до 20 MB)."));

    let bitmap: ImageBitmap;
    try {
        // Browsers apply the photo's EXIF rotation here, so phone pictures come out upright.
        bitmap = await createImageBitmap(file);
    } catch {
        throw new Error(t("Тази снимка не може да се отвори. Опитай с JPG или PNG."));
    }
    const crop = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = photoSize;
    const context = canvas.getContext("2d");
    if (!context) throw new Error(t("Снимката не може да се обработи."));
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, crop.x, crop.y, crop.size, crop.size, 0, 0, photoSize, photoSize);
    bitmap.close();

    const encode = (type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.85));
    // Older Safari cannot encode WebP and quietly returns PNG instead; JPEG keeps those uploads small.
    let blob = await encode("image/webp");
    if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
    if (!blob) throw new Error(t("Снимката не може да се обработи."));
    return { blob, preview: canvas.toDataURL(blob.type) };
}
