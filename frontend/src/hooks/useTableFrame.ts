import { createContext, useContext } from "react";
import type { ReactNode } from "react";

/** What the results screen needs from the page around the table, which it covers. */
export interface TableFrame {
    chatButton: ReactNode;
    chatOpen: boolean;
    error: string | null;
    onLeave: () => void;
    /** The host plays again without whoever hasn't answered. */
    onStartWithout: () => Promise<void>;
}

export const TableFrameContext = createContext<TableFrame | null>(null);
export const useTableFrame = () => useContext(TableFrameContext);
