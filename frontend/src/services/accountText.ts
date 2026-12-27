// Pure helpers for accounts, kept apart from the Supabase client so tests can import them.
import { t } from "./i18n.ts";

export interface AccountConfig {
    supabaseUrl: string;
    publishableKey: string;
}

/** GET /api/config reports test accounts (development and CI only, never with Supabase). */
export function wantsDevAccounts(value: unknown): boolean {
    return !!value && typeof value === "object" && (value as Record<string, unknown>).devAccounts === true;
}

export const devNameMax = 24;

/** A test account's token: "dev." plus the name in base64url (DevAccountRules.Token on the server). */
export function devToken(name: string): string {
    let binary = "";
    for (const byte of new TextEncoder().encode(name.trim())) binary += String.fromCharCode(byte);
    return "dev." + btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Reads GET /api/config. Returns null when accounts are off or the answer is malformed. */
export function parseAccountConfig(value: unknown): AccountConfig | null {
    if (!value || typeof value !== "object") return null;
    const config = value as Record<string, unknown>;
    if (config.accounts !== true || typeof config.supabaseUrl !== "string" || typeof config.publishableKey !== "string") return null;
    try {
        if (new URL(config.supabaseUrl).protocol !== "https:") return null;
    } catch {
        return null;
    }
    return config.publishableKey ? { supabaseUrl: config.supabaseUrl, publishableKey: config.publishableKey } : null;
}

export const minPasswordLength = 8;

export function validEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Bulgarian text for a Supabase Auth error (by its error code) or a failed request. */
export function authErrorText(error: { code?: string; status?: number; name?: string; message?: string } | null | undefined): string {
    switch (error?.code) {
        case "invalid_credentials": return t("Грешен имейл или парола.");
        case "user_already_exists":
        case "email_exists": return t("Вече има профил с този имейл. Влез вместо това.");
        case "weak_password": return t("Паролата е твърде слаба. Използвай поне {minPasswordLength} знака.", { minPasswordLength });
        case "email_address_invalid":
        case "validation_failed": return t("Невалиден имейл адрес.");
        case "email_not_confirmed": return t("Имейлът още не е потвърден.");
        case "over_request_rate_limit":
        case "over_email_send_rate_limit": return t("Твърде много опити. Опитай отново след малко.");
        case "signup_disabled":
        case "email_provider_disabled": return t("Регистрацията временно не е възможна.");
    }
    if (error?.name === "AuthRetryableFetchError" || error?.status === 0 || error?.name === "TypeError")
        return t("Няма връзка. Провери интернета и опитай отново.");
    return t("Нещо се обърка. Опитай отново.");
}
