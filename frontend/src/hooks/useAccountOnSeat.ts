import { useEffect, useRef } from "react";
import { showPhotoOnSeat, useAccount } from "../services/account";

type Hub = Parameters<typeof showPhotoOnSeat>[0];

/** Links the seat to the account when someone signs in (or their sign-in finishes loading) after sitting down. */
export function useAccountOnSeat(getConnection: () => Hub, seated: boolean) {
    const { status } = useAccount();
    const before = useRef(status);
    useEffect(() => {
        const signedInNow = before.current !== "signedIn" && status === "signedIn";
        before.current = status;
        if (signedInNow && seated) showPhotoOnSeat(getConnection());
    }, [status, seated, getConnection]);
}
