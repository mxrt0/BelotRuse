import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

export default function MatchViewport({ children, results }: { children: ReactNode; results: boolean }) {
    const frame = useRef<HTMLDivElement>(null);
    const table = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const viewport = frame.current;
        const content = table.current;
        if (results || !viewport || !content) return;
        let previousWidth = 0;
        let previousHeight = 0;
        let previousContentHeight = 0;
        const fit = () => {
            const width = viewport.clientWidth;
            const height = viewport.clientHeight;
            if (!width || !height) return;
            if (width === previousWidth && height === previousHeight && content.offsetHeight === previousContentHeight) return;

            content.style.setProperty("--table-min-height", "0px");
            if (!content.offsetHeight) return;
            const scale = Math.min(1, width / 320, height / content.offsetHeight);
            content.style.setProperty("--table-scale", String(scale));
            content.style.width = `${width / scale}px`;
            content.style.setProperty("--table-min-height", `${height / scale}px`);
            previousWidth = width;
            previousHeight = height;
            previousContentHeight = content.offsetHeight;
        };
        fit();
        let frameRequest = 0;
        const observer = new ResizeObserver(() => {
            if (frameRequest) return;
            frameRequest = window.requestAnimationFrame(() => {
                frameRequest = 0;
                fit();
            });
        });
        observer.observe(viewport);
        observer.observe(content);
        return () => {
            observer.disconnect();
            window.cancelAnimationFrame(frameRequest);
            content.style.removeProperty("width");
            content.style.removeProperty("--table-min-height");
            content.style.removeProperty("--table-scale");
        };
    }, [results]);

    return (
        <div ref={frame} className={`relative min-h-0 flex-1 ${results ? "grid overflow-y-auto overscroll-contain" : "overflow-clip"}`}>
            <div ref={table} className={results ? "grid min-w-0" : "absolute left-1/2 top-0 w-full min-w-[320px] origin-top"}
                style={results ? undefined : { transform: "translateX(-50%) scale(var(--table-scale, 1))" }}>
                {children}
            </div>
        </div>
    );
}
