import { apiBase } from "./apiBase.ts";

/** Mirrors Billing/BillingEndpoints.cs (camelCase). */
export interface PremiumView {
    until: string | null;
    active: boolean;
    subscribed: boolean;
    cancelsAtPeriodEnd: boolean;
    prizeUntil: string | null;
}

export interface BillingView {
    enabled: boolean;
    environment: "sandbox" | "production" | null;
    clientToken: string | null;
    monthlyPriceId: string | null;
    yearlyPriceId: string | null;
    premium: PremiumView | null;
    userId: string | null;
}

export type Plan = "monthly" | "yearly";

/** Recent games on the profile, as the server sends them (AccountEndpoints.RecentMatches / PremiumRecentMatches). */
export const historyLength = { free: 10, premium: 100 } as const;

/** The prices shown before Paddle's own load. They must match the prices in the Paddle catalog. */
export const listPrices: Record<Plan, string> = { monthly: "2,99 €", yearly: "19,99 €" };

/** How much less a year costs on the yearly plan than on twelve monthly payments, in whole percent. */
export function yearlySaving(prices: Record<Plan, string> = listPrices): number {
    const amount = (text: string) => Number(text.replace(/[^\d,]/g, "").replace(",", "."));
    return Math.floor((1 - amount(prices.yearly) / (12 * amount(prices.monthly))) * 100);
}

/** Paddle writes euros as "€2.99"; the site writes them as "2,99 €". Other currencies stay as Paddle shows them. */
export function displayPrice(price: string): string {
    const euros = price.match(/^€(\d+)\.(\d{2})$/);
    return euros ? `${euros[1]},${euros[2]} €` : price;
}

/** Days after the first payment in which a buyer gets a full refund, no reason needed. */
export const refundDays = 14;

/** What premium adds. Nothing here changes how a game is played or scored. */
export const premiumPerks = [
    { icon: "themes", title: "Допълнителни теми и гърбове", text: "Две теми за масата и два гърба за картите." },
    { icon: "emotes", title: "Анимирани емотикони", text: "Корона, огън, ракета и сърце." },
    { icon: "frame", title: "Златна рамка на профила", text: "Вижда се около снимката ти на масата." },
    { icon: "leagues", title: "Частни лиги", text: "Месечни турнири с приятели. За тях е безплатно." },
    { icon: "history", title: "Разширена история", text: `Последните ${historyLength.premium} игри вместо ${historyLength.free}.` }
] as const;

export async function loadBilling(accessToken: string | null): Promise<BillingView | null> {
    try {
        const response = await fetch(`${apiBase}/api/billing`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
        return response.ok ? await response.json() as BillingView : null;
    } catch {
        return null;
    }
}

/** A Paddle customer portal address (cancel, change plan, card, invoices), or null. */
export async function portalUrl(accessToken: string | null): Promise<string | null> {
    if (!accessToken) return null;
    try {
        const response = await fetch(`${apiBase}/api/billing/portal`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } });
        if (!response.ok) return null;
        const { url } = await response.json() as { url: string };
        return url.startsWith("https://") ? url : null;
    } catch {
        return null;
    }
}

// ---- Paddle.js, loaded only on the premium page ----

interface PaddlePreview {
    data: { details: { lineItems: { price: { id: string }; formattedTotals: { total: string } }[] } };
}

interface PaddleJs {
    Environment: { set(environment: "sandbox"): void };
    Initialize(options: { token: string; eventCallback?: (event: { name?: string }) => void }): void;
    PricePreview(request: { items: { priceId: string; quantity: number }[] }): Promise<PaddlePreview>;
    Checkout: {
        open(options: {
            items: { priceId: string; quantity: number }[];
            customer?: { email: string };
            customData?: Record<string, string>;
            settings?: { displayMode?: "overlay"; theme?: "dark" | "light"; locale?: string; successUrl?: string; allowLogout?: boolean };
        }): void;
    };
}

declare global {
    interface Window { Paddle?: PaddleJs }
}

const scriptUrl = "https://cdn.paddle.com/paddle/v2/paddle.js";
let ready: Promise<PaddleJs> | null = null;
const completedListeners = new Set<() => void>();

/** Loads and initializes Paddle.js once. Rejects when the script can't load (blocked, offline). */
export function loadPaddle(billing: BillingView): Promise<PaddleJs> {
    if (!billing.enabled || !billing.clientToken) return Promise.reject(new Error("Billing is off."));
    ready ??= new Promise<PaddleJs>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = scriptUrl;
        script.async = true;
        script.onload = () => {
            const paddle = window.Paddle;
            if (!paddle) { reject(new Error("Paddle did not load.")); return; }
            if (billing.environment !== "production") paddle.Environment.set("sandbox");
            paddle.Initialize({
                token: billing.clientToken!,
                eventCallback: event => { if (event.name === "checkout.completed") completedListeners.forEach(listener => listener()); }
            });
            resolve(paddle);
        };
        script.onerror = () => { ready = null; reject(new Error("Paddle did not load.")); };
        document.head.append(script);
    });
    return ready;
}

/** Called when a checkout finishes; the webhook may still be on its way. */
export function onCheckoutCompleted(listener: () => void): () => void {
    completedListeners.add(listener);
    return () => { completedListeners.delete(listener); };
}

export function priceIdFor(billing: BillingView, plan: Plan): string | null {
    return plan === "monthly" ? billing.monthlyPriceId : billing.yearlyPriceId;
}

/** Each plan's price with the buyer's VAT, as Paddle works it out ("2,99 €"). */
export async function loadPrices(paddle: PaddleJs, billing: BillingView): Promise<Partial<Record<Plan, string>>> {
    const plans = (["monthly", "yearly"] as const).map(plan => [plan, priceIdFor(billing, plan)] as const).filter(([, id]) => id);
    const preview = await paddle.PricePreview({ items: plans.map(([, priceId]) => ({ priceId: priceId!, quantity: 1 })) });
    const prices: Partial<Record<Plan, string>> = {};
    for (const [plan, id] of plans) {
        const line = preview.data.details.lineItems.find(item => item.price.id === id);
        if (line) prices[plan] = displayPrice(line.formattedTotals.total);
    }
    return prices;
}

/** Opens Paddle's checkout overlay. The account id rides along so the webhook knows whose premium it is. */
export function openCheckout(paddle: PaddleJs, billing: BillingView, plan: Plan, email: string | null): void {
    const priceId = priceIdFor(billing, plan);
    if (!priceId || !billing.userId) return;
    paddle.Checkout.open({
        items: [{ priceId, quantity: 1 }],
        customData: { userId: billing.userId },
        ...(email ? { customer: { email } } : {}),
        settings: { displayMode: "overlay", theme: "dark", allowLogout: false }
    });
}

/** "6 януари 2030". */
export function premiumDate(value: string): string {
    return new Intl.DateTimeFormat("bg-BG", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Sofia" })
        .format(new Date(value)).replace(/\s*г\.$/, "");
}
