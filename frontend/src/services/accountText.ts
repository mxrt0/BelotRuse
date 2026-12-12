// Pure helpers for accounts, kept apart from the Supabase client so tests can import them.

export interface AccountConfig {
    supabaseUrl: string;
    publishableKey: string;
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
        case "invalid_credentials": return "Грешен имейл или парола.";
        case "user_already_exists":
        case "email_exists": return "Вече има профил с този имейл. Влезте вместо това.";
        case "weak_password": return `Паролата е твърде слаба. Използвайте поне ${minPasswordLength} знака.`;
        case "email_address_invalid":
        case "validation_failed": return "Невалиден имейл адрес.";
        case "email_not_confirmed": return "Имейлът още не е потвърден.";
        case "over_request_rate_limit":
        case "over_email_send_rate_limit": return "Твърде много опити. Опитайте отново след малко.";
        case "signup_disabled":
        case "email_provider_disabled": return "Регистрацията временно не е възможна.";
    }
    if (error?.name === "AuthRetryableFetchError" || error?.status === 0 || error?.name === "TypeError")
        return "Няма връзка. Проверете интернета и опитайте отново.";
    return "Нещо се обърка. Опитайте отново.";
}
