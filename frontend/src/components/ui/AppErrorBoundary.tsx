import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { LogoMark } from "./Brand";
import { reportError } from "../../services/monitoring";
import { t } from "../../services/i18n";

/** Catches a crash anywhere in the app, reports it, and offers a reload instead of a blank page. */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        reportError(Object.assign(error, { componentStack: info.componentStack }));
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return <main role="alert" className="grid min-h-dvh place-items-center bg-felt-950 px-6 text-center text-ink">
            <div>
                <LogoMark className="mx-auto size-16" />
                <h1 className="mt-4 text-2xl font-semibold">{t("Нещо се обърка")}</h1>
                <p className="mt-2 text-sm text-muted">{t("Презареди страницата. Ако беше на маса, ще се върнеш на мястото си.")}</p>
                <button type="button" onClick={() => window.location.reload()}
                    className="mt-6 min-h-11 cursor-pointer rounded-xl bg-gold-500 px-6 font-bold text-felt-950 transition hover:bg-gold-400">
                    {t("Презареди")}
                </button>
            </div>
        </main>;
    }
}
