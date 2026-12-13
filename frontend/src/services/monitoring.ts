import { loadConfig } from "./config.ts";
import { pagePath, parseMonitoringConfig } from "./monitoringConfig.ts";
import type { AnalyticsEvent } from "./monitoringConfig.ts";

// Error reports (Sentry) and cookieless visit counts (Umami). Both load only when the server
// reports them as configured, so a site without them downloads nothing extra.

interface Umami {
    track(event?: string | ((props: Record<string, unknown>) => Record<string, unknown>), data?: Record<string, unknown>): void;
}

declare global {
    interface Window { umami?: Umami }
}

type SentryModule = typeof import("@sentry/react");
let sentry: SentryModule | null = null;
let analyticsOn = false;

export async function startMonitoring(): Promise<void> {
    const config = parseMonitoringConfig(await loadConfig());
    if (config.sentryDsn) {
        try {
            sentry = await import("@sentry/react");
            sentry.init({
                dsn: config.sentryDsn,
                tracesSampleRate: 0,
                environment: import.meta.env.MODE
            });
        } catch {
            sentry = null;
        }
    }
    if (config.umami) {
        analyticsOn = true;
        const script = Object.assign(document.createElement("script"), { src: config.umami.scriptUrl, defer: true });
        script.dataset.websiteId = config.umami.websiteId;
        // Pages are hash routes, so visits are sent by hand with the route only (see trackPage).
        script.dataset.autoTrack = "false";
        script.addEventListener("load", () => trackPage());
        document.head.append(script);
    }
}

/** Sends a visit for the current page, without its query (room codes stay private). */
export function trackPage(): void {
    if (!analyticsOn) return;
    const url = pagePath(window.location.hash);
    window.umami?.track(props => ({ ...props, url, referrer: "" }));
}

export function track(event: AnalyticsEvent, data?: Record<string, string | number | boolean>): void {
    if (analyticsOn) window.umami?.track(event, data);
}

export function reportError(error: unknown): void {
    sentry?.captureException(error);
}
