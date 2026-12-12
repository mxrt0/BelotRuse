// The API's origin. Empty in production (same origin); VITE_API_URL points a dev build at a separate API.
export const apiBase = ((import.meta.env?.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");

/** A photo address from the server (always a path on our API) as an image source. */
export function photoSource(photo: string | null | undefined): string | undefined {
    return photo && photo.startsWith("/api/avatars/") ? `${apiBase}${photo}` : undefined;
}
