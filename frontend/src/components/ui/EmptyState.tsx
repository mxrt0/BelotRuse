import { useState } from "react";
import type { ReactNode } from "react";
import AccountDialog from "../AccountDialog";
import { compactOutline, compactPrimary } from "./styles";
import { t } from "../../services/i18n";

/** A page or list with nothing to show: one short line and what to do about it. */
export default function EmptyState({ title, text, art, heading: Heading = "h2", className = "", children }: {
    title: string;
    text?: string;
    art?: ReactNode;
    /** "h1" when it is the whole page. */
    heading?: "h1" | "h2" | "p";
    className?: string;
    children?: ReactNode;
}) {
    return <section className={`flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-10 text-center ${className}`}>
        {art && <div aria-hidden="true" className="mb-4">{art}</div>}
        <Heading className="text-lg font-semibold text-balance">{title}</Heading>
        {text && <p className="mt-1.5 max-w-xs text-sm leading-6 text-balance text-soft">{text}</p>}
        {children && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{children}</div>}
    </section>;
}

/** The same card for a page that needs an account. */
export function SignInCard({ title, text, heading, className }: { title: string; text: string; heading?: "h1" | "h2"; className?: string }) {
    const [dialog, setDialog] = useState<"signIn" | "signUp" | null>(null);
    return <>
        <EmptyState title={title} text={text} heading={heading} className={className}>
            <button type="button" onClick={() => setDialog("signIn")} className={compactOutline}>{t("Вход")}</button>
            <button type="button" onClick={() => setDialog("signUp")} className={compactPrimary}>{t("Регистрация")}</button>
        </EmptyState>
        {dialog && <AccountDialog initialMode={dialog} onClose={() => setDialog(null)} />}
    </>;
}
