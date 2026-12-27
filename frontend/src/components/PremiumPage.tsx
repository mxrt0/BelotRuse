import SiteTopbar from "./ui/SiteTopbar";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getAccessToken, refreshPremium, useAccount } from "../services/account";
import { listPrices, loadBilling, loadPaddle, loadPrices, onCheckoutCompleted, openCheckout, portalUrl, premiumDate, premiumPerks, refundDays, yearlySaving } from "../services/premium";
import type { BillingView, Plan } from "../services/premium";
import { track } from "../services/monitoring";
import AccountDialog from "./AccountDialog";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import { compactOutline, compactPrimary, pageTitle } from "./ui/styles";
import { t } from "../services/i18n";

const plans: { id: Plan; title: string; period: string; note?: string }[] = [
    { id: "monthly", title: t("Месечно"), period: t("на месец") },
    { id: "yearly", title: t("Годишно"), period: t("на година"), note: t("Най-изгодно") }
];

const perkIcons: Record<(typeof premiumPerks)[number]["icon"], ReactNode> = {
    themes: <><rect x="3" y="5.5" width="8.5" height="11.5" rx="1.8" /><path d="M8 5.5V4.300A1.800 1.800 0 0 1 9.800 2.500h5.400A1.800 1.800 0 0 1 17 4.300v8.400a1.800 1.800 0 0 1-1.800 1.800h-3.700" /><path d="m7.250 9 1.900 2.250-1.900 2.250-1.900-2.250Z" /></>,
    emotes: <><circle cx="10" cy="10" r="7" /><path d="M7 11.800a3.700 3.700 0 0 0 6 0M7.600 8v.010M12.400 8v.010" /></>,
    frame: <><circle cx="10" cy="10" r="7.300" /><circle cx="10" cy="8.300" r="2.300" /><path d="M5.900 14.600a4.600 4.600 0 0 1 8.200 0" /></>,
    leagues: <><path d="M6.500 3.500h7v4a3.500 3.500 0 0 1-7 0Z" /><path d="M6.500 5H4a2 2 0 0 0 2.500 3M13.500 5H16a2 2 0 0 1-2.500 3M10 11v3m-3 2.500h6" /></>,
    history: <><path d="M3.200 10a6.800 6.800 0 1 0 2-4.800L3.200 7.200" /><path d="M3.200 3.500v3.700h3.700M10 6.500V10l2.500 1.700" /></>
};

const gold = `${compactPrimary} w-full`;
const outline = compactOutline;
const termsLink = "inline-flex min-h-11 items-center font-medium text-gold-400 underline underline-offset-4 hover:text-gold-500";

function Status({ billing }: { billing: BillingView }) {
    const [opening, setOpening] = useState(false);
    const [failed, setFailed] = useState(false);
    const premium = billing.premium;
    if (!premium?.active || !premium.until) return null;
    const manage = async () => {
        setOpening(true);
        setFailed(false);
        const url = await portalUrl(getAccessToken());
        setOpening(false);
        if (url) window.location.assign(url);
        else setFailed(true);
    };
    return <section className="mt-6 rounded-2xl border border-gold-500/35 bg-gold-500/[0.07] px-5 py-5 text-center">
        <p aria-hidden="true" className="text-3xl">👑</p>
        <p className="mt-2 text-lg font-semibold">{t("Премиум до {premiumDate}", { premiumDate: premiumDate(premium.until) })}</p>
        <p className="mt-1 text-sm text-soft">
            {premium.subscribed
                ? premium.cancelsAtPeriodEnd ? t("Абонаментът няма да се поднови.") : t("Абонаментът се подновява автоматично.")
                : t("Награда от седмичен турнир.")}
        </p>
        {premium.subscribed && billing.enabled && <>
            <button type="button" onClick={() => void manage()} disabled={opening} className={`${outline} mt-4`}>
                {opening ? t("Отваряме…") : t("Управлявай абонамента")}
            </button>
            {failed && <p role="status" className="mt-2 text-xs text-rose-200">{t("Страницата на абонамента не се отвори. Опитай пак след малко.")}</p>}
        </>}
    </section>;
}

export default function PremiumPage() {
    const account = useAccount();
    const signedIn = account.status === "signedIn";
    const [billing, setBilling] = useState<BillingView | null | undefined>();
    const [prices, setPrices] = useState<Partial<Record<Plan, string>>>({});
    const [paddleFailed, setPaddleFailed] = useState(false);
    const [waiting, setWaiting] = useState(false);
    const [signIn, setSignIn] = useState(false);
    const accountsOff = account.status === "off";
    const selling = !!billing?.enabled && !accountsOff;

    useEffect(() => { window.scrollTo(0, 0); track("premium_viewed"); }, []);
    useEffect(() => {
        if (account.status === "loading") return;
        let current = true;
        void loadBilling(getAccessToken()).then(result => { if (current) setBilling(result); });
        return () => { current = false; };
    }, [account.status]);

    // Paddle.js loads only here, and only when selling is on.
    useEffect(() => {
        if (!billing?.enabled || accountsOff) return;
        let current = true;
        loadPaddle(billing)
            .then(paddle => loadPrices(paddle, billing))
            .then(result => { if (current) setPrices(result); })
            .catch(() => { if (current) setPaddleFailed(true); });
        return () => { current = false; };
    }, [billing, accountsOff]);

    // After paying, the webhook switches premium on within seconds; check until it has.
    useEffect(() => onCheckoutCompleted(() => {
        setWaiting(true);
        track("premium_purchased");
        let tries = 0;
        const timer = window.setInterval(async () => {
            tries++;
            const active = await refreshPremium();
            if (active || tries >= 20) {
                window.clearInterval(timer);
                setWaiting(false);
                setBilling(await loadBilling(getAccessToken()));
            }
        }, 2000);
    }), []);

    const buy = async (plan: Plan) => {
        if (!billing) return;
        if (!signedIn) { setSignIn(true); return; }
        track("premium_checkout", { plan });
        try {
            openCheckout(await loadPaddle(billing), billing, plan, account.email);
        } catch {
            setPaddleFailed(true);
        }
    };

    const premiumActive = !!billing?.premium?.active;

    return (
        <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#2a2a1b_0%,#0b1413_55%)] pb-16 text-ink">
            <SiteTopbar />
            <div className="mx-auto max-w-md px-4 sm:px-7 lg:max-w-2xl">

                <h1 className={`${pageTitle} mt-6 text-center`}>{t("Премиум")}</h1>
                <p className="mx-auto mt-2 max-w-sm text-balance text-center text-sm leading-6 text-soft">
                    {t("Персонализирай профила си и отключи допълнителни възможности.")}
                </p>

                {billing === undefined && !accountsOff && <LoadingBlock className="py-10" />}
                {billing && <Status billing={billing} />}

                <ul className="mt-6 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 sm:px-5">
                    {premiumPerks.map(perk => <li key={perk.title} className="flex items-center gap-3.5 py-3">
                        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-gold-500/10 text-gold-500">
                            <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{perkIcons[perk.icon]}</svg>
                        </span>
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">{perk.title}</span>
                            <span className="block text-xs leading-5 text-soft">{perk.text}</span>
                        </span>
                    </li>)}
                </ul>

                {waiting && <p role="status" className="mt-6 rounded-2xl bg-gold-500/10 px-4 py-3 text-center text-sm text-gold-400">
                    {t("Благодарим! Включваме премиум, това отнема няколко секунди…")}
                </p>}

                {/* The prices show even while selling is off or the API sleeps: Paddle's website review needs them in public. */}
                {!(selling && premiumActive) && <section aria-label={t("Планове")} className="mt-7 grid grid-cols-2 gap-3">
                    {plans.map(plan => <div key={plan.id}
                        className={`relative flex flex-col rounded-2xl border px-3 pb-4 pt-5 text-center sm:px-4 ${plan.note ? "border-gold-500/50 bg-gold-500/[0.05]" : "border-white/10 bg-white/[0.03]"}`}>
                        {plan.note && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold-500 px-2.5 py-0.5 text-[11px] font-semibold text-felt-950">{plan.note}</span>}
                        <span className="text-sm font-medium text-soft">{plan.title}</span>
                        <span className="mt-1.5 min-h-8 text-2xl font-semibold tabular-nums">{prices[plan.id] ?? listPrices[plan.id]}</span>
                        <span className="text-xs text-muted">{plan.period}</span>
                        {/* Kept empty on the monthly plan, so both buttons stay on one line. */}
                        <span className="mt-1.5 min-h-5 text-xs font-medium leading-5 text-gold-400">{plan.id === "yearly" && t("Спестяваш {yearlySaving}%", { yearlySaving: yearlySaving() })}</span>
                        {selling && <button type="button" onClick={() => void buy(plan.id)} disabled={paddleFailed || waiting} className={`${gold} mt-3 min-h-11 px-2`}>
                            {signedIn ? t("Абонирай се") : t("Влез и се абонирай")}
                        </button>}
                    </div>)}
                </section>}
                {(accountsOff || billing && !selling) && <section className="mt-7 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-6 text-center">
                    <h2 className="text-base font-semibold">{t("Скоро")}</h2>
                    <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-soft">
                        {t("Дотогава можеш да го спечелиш в седмичните турнири: 30 дни за първото място, 7 за второто и третото.")}
                    </p>
                    {!accountsOff && <a href="#/cups" className={`${outline} mt-4 inline-flex items-center`}>{t("Към турнирите")}</a>}
                </section>}

                {selling && paddleFailed && <p role="status" className="mt-3 text-center text-xs text-rose-200">
                    {t("Плащането не се зареди. Спри блокирането на реклами за сайта или опитай от друг браузър.")}
                </p>}

                <section aria-labelledby="premium-terms" className="selectable mt-7 text-[13px] leading-5 text-soft">
                    <h2 id="premium-terms" className="text-sm font-semibold text-ink">{t("Условия на абонамента")}</h2>
                    <div className="mt-2 space-y-2">
                        <p>{t("Подновява се автоматично всеки месец или година, докато не го откажеш.")}</p>
                        <p>{t("Отказваш по всяко време от „Управлявай абонамента“. Премиум остава активен до края на платения период.")}</p>
                        <p>{t("До {refundDays} дни след първото плащане връщаме цялата сума.", { refundDays })}</p>
                        <p>{t("Цените са с ДДС. Продавачът е Paddle.com: обработва плащането и издава фактурата.")}</p>
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-5">
                        <a href="#/refunds" className={termsLink}>{t("Връщане на суми")}</a>
                        <a href="#/terms" className={termsLink}>{t("Условия за ползване")}</a>
                    </p>
                </section>

                <SiteFooter />
            </div>
            {signIn && <AccountDialog initialMode="signIn" onClose={() => setSignIn(false)} />}
        </main>
    );
}
