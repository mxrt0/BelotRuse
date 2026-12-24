import { useEffect, useState } from "react";

/** Gives focus back to what opened a dialog once it closes. Read while rendering, before the dialog takes the focus. */
export function useReturnFocus() {
    const [opener] = useState(() => document.activeElement as HTMLElement | null);
    useEffect(() => () => opener?.focus?.(), [opener]);
}
