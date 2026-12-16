import { useEffect, useRef } from "react";

/**
 * A ref that always holds the latest value. Dialogs use it for onClose: callers pass a new function on
 * every render, and an effect that depended on it would re-run and steal focus from the field being typed in.
 */
export function useLatest<T>(value: T) {
    const ref = useRef(value);
    useEffect(() => { ref.current = value; }, [value]);
    return ref;
}
