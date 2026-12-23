// The API's origin. Empty when the API serves the site itself (Docker, the dev proxy); VITE_API_URL names a separate one, as on kartarena.bg.
export const apiBase = ((import.meta.env?.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");

/** A photo address from the server (always a path on our API) as an image source. */
export function photoSource(photo: string | null | undefined): string | undefined {
    return photo && photo.startsWith("/api/avatars/") ? `${apiBase}${photo}` : undefined;
}
