import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { LogoMark } from "./Brand";
import { reportError } from "../../services/monitoring";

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
                <h1 className="mt-4 text-2xl font-semibold">Нещо се обърка</h1>
                <p className="mt-2 text-sm text-muted">Презаредете страницата. Ако бяхте на маса, ще се върнете на мястото си.</p>
                <button type="button" onClick={() => window.location.reload()}
                    className="mt-6 min-h-11 cursor-pointer rounded-lg bg-gold-500 px-6 font-bold text-felt-950 transition hover:bg-gold-400">
                    Презареди
                </button>
            </div>
        </main>;
    }
}
