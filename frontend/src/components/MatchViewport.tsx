import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

export default function MatchViewport({ children, results }: { children: ReactNode; results: boolean }) {
    const frame = useRef<HTMLDivElement>(null);
    const table = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const viewport = frame.current;
        const content = table.current;
        if (results || !viewport || !content) return;
        const fit = () => {
            if (!viewport.clientWidth || !viewport.clientHeight) return;
            content.style.setProperty("--table-min-height", "0px");
            if (!content.offsetHeight) return;
            const scale = Math.min(1, viewport.clientWidth / 320,
                viewport.clientHeight / content.offsetHeight);
            content.style.setProperty("--table-scale", String(scale));
            content.style.width = `${viewport.clientWidth / scale}px`;
            content.style.setProperty("--table-min-height", `${viewport.clientHeight / scale}px`);
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(viewport);
        observer.observe(content);
        return () => {
            observer.disconnect();
            content.style.removeProperty("width");
            content.style.removeProperty("--table-min-height");
            content.style.removeProperty("--table-scale");
        };
    }, [results]);

    return (
        <div ref={frame} className={`relative min-h-0 flex-1 ${results ? "overflow-y-auto overscroll-contain" : "overflow-clip"}`}>
            <div ref={table} className={results ? undefined : "absolute left-1/2 top-0 w-full min-w-[320px] origin-top"}
                style={results ? undefined : { transform: "translateX(-50%) scale(var(--table-scale, 1))" }}>
                {children}
            </div>
        </div>
    );
}
