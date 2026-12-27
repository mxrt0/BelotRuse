import { useEffect, useState } from "react";
import { getAccessToken } from "./account.ts";
import { apiBase } from "./apiBase.ts";
import { loadConfig } from "./config.ts";
import { isAppleTouch, isInstalled } from "./install.ts";
import { language, t } from "./i18n.ts";

// Notifications on this device. The server encrypts them for this browser (Social/PushNotifications.cs) and public/sw.js
// shows them. Nothing asks for permission until the player turns a switch on.

export interface PushChoices { invites: boolean; messages: boolean; cups: boolean }
export const noPush: PushChoices = { invites: false, messages: false, cups: false };

export const pushTexts: { id: keyof PushChoices; label: string }[] = [
    { id: "invites", label: t("Покани за маса") },
    { id: "messages", label: t("Съобщения") },
    { id: "cups", label: t("Седмични турнири") }
];

/** What this browser can do: "install" means an iPhone, where the site must be on the home screen first. */
export type PushSupport = "ready" | "blocked" | "install" | "unsupported";

export function pushSupport(): PushSupport {
    if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)
        return Notification.permission === "denied" ? "blocked" : "ready";
    return isAppleTouch(navigator.userAgent, navigator.maxTouchPoints) && !isInstalled() ? "install" : "unsupported";
}

/** The site's public key from /api/config, or null while notifications are off on the server. */
export function pushKeyOf(config: unknown): string | null {
    const key = (config as { pushKey?: unknown } | null)?.pushKey;
    return typeof key === "string" && /^[\w-]{80,100}$/.test(key) ? key : null;
}

/** Null until known and while the server has notifications off, so nothing about them is shown. */
export function usePushKey(): string | null {
    const [key, setKey] = useState<string | null>(null);
    useEffect(() => {
        let live = true;
        void loadConfig().then(config => { if (live) setKey(pushKeyOf(config)); });
        return () => { live = false; };
    }, []);
    return key;
}

export function toBase64Url(bytes: ArrayBuffer | null): string {
    return bytes ? btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") : "";
}

function send(path: string, method: string, body: unknown): Promise<Response> {
    return fetch(`${apiBase}/api/push${path}`, {
        method, headers: { Authorization: `Bearer ${getAccessToken()}`, "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
}

async function subscription(): Promise<PushSubscription | null> {
    if (!("serviceWorker" in navigator)) return null;
    const registration = await navigator.serviceWorker.getRegistration("/");
    return await registration?.pushManager?.getSubscription() ?? null;
}

/** What this device is told about for the signed-in player. Another player's switches on the same browser count as off. */
export async function loadPush(key: string): Promise<PushChoices | null> {
    try {
        const device = await subscription();
        if (!device || toBase64Url(device.options.applicationServerKey) !== key) return noPush;
        const response = await send("/status", "POST", { endpoint: device.endpoint });
        if (response.status === 204) return noPush;
        return response.ok ? await response.json() as PushChoices : null;
    } catch {
        return null;
    }
}

export type SaveResult = "saved" | "blocked" | "failed";

/** Saves the switches. The first one asks the browser for permission; turning the last one off removes the device. */
export async function savePush(key: string, choices: PushChoices): Promise<SaveResult> {
    try {
        if (!choices.invites && !choices.messages && !choices.cups) return await forgetDevice() ? "saved" : "failed";
        // Asked before anything else is awaited: Safari only allows it straight after the tap.
        if (Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") return "blocked";
        await navigator.serviceWorker.register("/sw.js");
        const { pushManager } = await navigator.serviceWorker.ready;
        let device = await pushManager.getSubscription();
        // Made for an older key of the site: it would never receive anything.
        if (device && toBase64Url(device.options.applicationServerKey) !== key) { await device.unsubscribe(); device = null; }
        device ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        const response = await send("", "PUT", {
            endpoint: device.endpoint, p256dh: toBase64Url(device.getKey("p256dh")), auth: toBase64Url(device.getKey("auth")), ...choices, language
        });
        return response.ok ? "saved" : "failed";
    } catch {
        return "failed";
    }
}

/** Notifications here follow the site's language, also after the player changes it. Nothing is sent without a device. */
export async function updatePushLanguage(): Promise<void> {
    const device = await subscription().catch(() => null);
    if (device) await send("/language", "POST", { endpoint: device.endpoint, language }).catch(() => undefined);
}

/** Stops notifications on this device, also on signing out, so the next person here doesn't get them. */
export async function forgetDevice(): Promise<boolean> {
    const device = await subscription();
    if (!device) return true;
    const removed = await send("/remove", "POST", { endpoint: device.endpoint }).then(response => response.ok, () => false);
    // Without its subscription the browser receives nothing, even if the server couldn't be told; it learns at its next try.
    return await device.unsubscribe() || removed;
}
