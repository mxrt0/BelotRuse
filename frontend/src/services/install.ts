import { useSyncExternalStore } from "react";

// Adding the site to the home screen. Chrome and Edge offer it through an event that comes once, early, so main.tsx
// starts listening before anything else; Safari on iPhone has no such event and gets instructions instead.

interface InstallEvent extends Event { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
export type InstallWay = "prompt" | "iphone" | null;

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
function setOffer(next: InstallEvent | null) {
    offer = next;
    listeners.forEach(listener => listener());
}

export function listenForInstall() {
    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        setOffer(event as InstallEvent);
    });
    window.addEventListener("appinstalled", () => setOffer(null));
}

/** An iPhone or iPad. iPads call themselves Macs, but only they have a touch screen. */
export function isAppleTouch(userAgent: string, touchPoints: number): boolean {
    return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
}

/** Opened from its own icon rather than in a browser tab. */
export function isInstalled(): boolean {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function current(): InstallWay {
    if (isInstalled()) return null;
    if (offer) return "prompt";
    return isAppleTouch(navigator.userAgent, navigator.maxTouchPoints) ? "iphone" : null;
}

/** How this browser can add the site to the home screen; null when it can't or already has. */
export function useInstall(): InstallWay {
    return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, current, () => null);
}

/** Opens the browser's own question. It can be asked only once per offer. */
export async function askToInstall(): Promise<boolean> {
    const event = offer;
    if (!event) return false;
    setOffer(null);
    await event.prompt();
    return (await event.userChoice).outcome === "accepted";
}
