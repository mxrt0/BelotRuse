import { useEffect, useState } from "react";
import { getAccessToken, refreshPremium, useAccount } from "../services/account";
import { loadBilling, loadPaddle, loadPrices, onCheckoutCompleted, openCheckout, portalUrl, premiumDate, premiumPerks } from "../services/premium";
import type { BillingView, Plan } from "../services/premium";
import { track } from "../services/monitoring";
import AccountDialog from "./AccountDialog";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import { Wordmark } from "./ui/Brand";

const plans: { id: Plan; title: string; period: string; note?: string }[] = [
    { id: "monthly", title: "Месечно", period: "на месец" },
    { id: "yearly", title: "Годишно", period: "на година", note: "Най-изгодно" }
];

const gold = "min-h-12 w-full cursor-pointer rounded-full bg-[#e5be78] px-5 text-sm font-semibold text-[#17241d] transition hover:bg-[#f0cd8b] disabled:cursor-default disabled:opacity-60";
const outline = "min-h-11 cursor-pointer rounded-full border border-[#e5be78]/45 px-5 text-sm font-semibold text-[#e5be78] transition hover:bg-[#e5be78]/10 disabled:opacity-60";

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
    return <section className="mt-6 rounded-3xl border border-[#e5be78]/35 bg-[#e5be78]/[0.07] px-5 py-5 text-center">
        <p aria-hidden="true" className="text-3xl">👑</p>
        <p className="mt-2 text-lg font-semibold">Премиум до {premiumDate(premium.until)}</p>
        <p className="mt-1 text-sm text-[#a9b8af]">
            {premium.subscribed
                ? premium.cancelsAtPeriodEnd ? "Абонаментът няма да се поднови." : "Абонаментът се подновява сам."
                : "Награда от седмичната купа."}
        </p>
        {premium.subscribed && billing.enabled && <>
            <button type="button" onClick={() => void manage()} disabled={opening} className={`${outline} mt-4`}>
                {opening ? "Отваряме…" : "Управлявай абонамента"}
            </button>
            {failed && <p role="status" className="mt-2 text-xs text-rose-200">Страницата на абонамента не се отвори. Опитайте пак след малко.</p>}
        </>}
    </section>;
}

export default function PremiumPage({ onBack }: { onBack: () => void }) {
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
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#2a2a1b_0%,#0b1413_55%)] px-4 pb-16 text-[#f6f4eb] sm:px-7">
            <div className="mx-auto max-w-md">
                <header className="relative flex h-16 items-center justify-center">
                    <button type="button" onClick={onBack} aria-label="Назад"
                        className="absolute left-0 grid size-10 cursor-pointer place-items-center rounded-full text-[#e5be78] transition hover:bg-white/5">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
                    </button>
                    <span className="text-lg font-bold"><Wordmark accent="text-[#e5be78]" /></span>
                </header>

                <h1 className="mt-6 text-center text-3xl font-semibold tracking-tight">Премиум</h1>
                <p className="mx-auto mt-2 max-w-xs text-center text-sm leading-6 text-[#a9b8af]">
                    Повече за окото на масата и подкрепа за сайта. Играта, рейтингът и ботовете са едни и същи за всички.
                </p>

                {billing === undefined && !accountsOff && <LoadingBlock className="py-10" />}
                {billing && <Status billing={billing} />}

                <ul className="mt-7 space-y-2">
                    {premiumPerks.map(perk => <li key={perk.title} className="flex gap-3.5 rounded-2xl bg-white/[0.035] px-4 py-3.5">
                        <span aria-hidden="true" className="text-2xl leading-7">{perk.icon}</span>
                        <span>
                            <span className="block text-sm font-semibold">{perk.title}</span>
                            <span className="block text-xs leading-5 text-[#a9b8af]">{perk.text}</span>
                        </span>
                    </li>)}
                </ul>

                {waiting && <p role="status" className="mt-6 rounded-2xl bg-[#e5be78]/10 px-4 py-3 text-center text-sm text-[#f5e2b5]">
                    Благодарим! Включваме премиум, това отнема няколко секунди…
                </p>}

                {(accountsOff || billing && !selling) && <section className="mt-7 rounded-3xl border border-white/[0.08] bg-white/[0.03] px-5 py-6 text-center">
                    <h2 className="text-base font-semibold">Скоро</h2>
                    <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-[#a9b8af]">
                        Абонаментите още не са отворени. Дотогава премиум се печели в седмичните купи: първото място носи 30 дни, второто и третото по 7.
                    </p>
                    {!accountsOff && <a href="#/cups" className={`${outline} mt-4 inline-flex items-center`}>Към купите</a>}
                </section>}

                {selling && !premiumActive && <section aria-label="Планове" className="mt-7 grid grid-cols-2 gap-2.5">
                    {plans.map(plan => <div key={plan.id}
                        className={`relative flex flex-col rounded-3xl border px-4 pb-4 pt-5 text-center ${plan.note ? "border-[#e5be78]/50 bg-[#e5be78]/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
                        {plan.note && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#e5be78] px-2.5 py-0.5 text-[11px] font-semibold text-[#17241d]">{plan.note}</span>}
                        <span className="text-sm font-medium text-[#c9d4cd]">{plan.title}</span>
                        <span className="mt-1.5 min-h-8 text-2xl font-semibold tabular-nums">{prices[plan.id] ?? (paddleFailed ? "—" : "…")}</span>
                        <span className="text-xs text-[#8fa197]">{plan.period}</span>
                        <button type="button" onClick={() => void buy(plan.id)} disabled={paddleFailed || waiting} className={`${gold} mt-4 min-h-11`}>
                            {signedIn ? "Абонирай се" : "Влез и се абонирай"}
                        </button>
                    </div>)}
                </section>}
                {selling && paddleFailed && <p role="status" className="mt-3 text-center text-xs text-rose-200">
                    Плащането не се зареди. Спрете блокирането на реклами за сайта или опитайте от друг браузър.
                </p>}

                {selling && <p className="mt-6 text-center text-[11px] leading-5 text-[#8fa197]">
                    Абонаментът се подновява сам, докато не го откажете; отказвате с два клика от „Управлявай абонамента“ и премиум остава до края на платения период.
                    Поръчката се обработва от Paddle.com, който е продавачът и издава фактурата. Цените са с ДДС.
                    Вижте <a href="#/terms" className="underline underline-offset-2 hover:text-[#e5be78]">условията</a>.
                </p>}

                <SiteFooter />
            </div>
            {signIn && <AccountDialog initialMode="signIn" onClose={() => setSignIn(false)} />}
        </main>
    );
}
