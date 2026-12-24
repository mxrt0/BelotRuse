const focusable = "a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, summary, [tabindex]:not([tabindex='-1'])";

/** Where Tab should go next inside a dialog, or null to let the browser move on by itself. */
export function wrapFocus<T>(items: T[], current: T | null, backwards: boolean): T | null {
    if (items.length === 0) return null;
    const index = current === null ? -1 : items.indexOf(current);
    if (index === -1) return backwards ? items[items.length - 1] : items[0];
    if (backwards) return index === 0 ? items[items.length - 1] : null;
    return index === items.length - 1 ? items[0] : null;
}

/** Keeps Tab inside the open dialog (the last one, when they are stacked), so it never reaches the page behind it. */
export function keepFocusInDialogs(): void {
    document.addEventListener("keydown", event => {
        if (event.key !== "Tab" || event.defaultPrevented) return;
        const dialog = [...document.querySelectorAll<HTMLElement>("[role=dialog][aria-modal=true]")].at(-1);
        if (!dialog) return;
        // What is not drawn cannot take focus.
        const items = [...dialog.querySelectorAll<HTMLElement>(focusable)].filter(item => item.checkVisibility?.() ?? true);
        const next = wrapFocus(items, document.activeElement as HTMLElement | null, event.shiftKey);
        if (!next) return;
        event.preventDefault();
        next.focus();
    });
}
