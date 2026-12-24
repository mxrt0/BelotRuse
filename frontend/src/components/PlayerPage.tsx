import { useEffect, useState } from "react";
import { useAccount } from "../services/account";
import { playerIdFromHash } from "../services/players";
import AccountDialog from "./AccountDialog";
import PlayerProfile from "./PlayerProfile";
import { LoadingBlock } from "./ui/Loading";
import SiteFooter from "./ui/SiteFooter";
import SiteTopbar from "./ui/SiteTopbar";

/** #/player?id=…: a player's public page. Only signed-in players can open one. */
export default function PlayerPage() {
    const account = useAccount();
    const [id, setId] = useState(() => playerIdFromHash(window.location.hash));
    const [signIn, setSignIn] = useState(false);
    // A link to another player while this page is open.
    useEffect(() => {
        const follow = () => setId(playerIdFromHash(window.location.hash));
        window.addEventListener("hashchange", follow);
        return () => window.removeEventListener("hashchange", follow);
    }, []);
    useEffect(() => { window.scrollTo(0, 0); }, [id]);

    return <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-16 text-ink">
        <SiteTopbar />
        <div className="mx-auto max-w-md px-4 pt-6 sm:max-w-2xl sm:px-7 lg:max-w-4xl">
            {account.status === "loading" ? <LoadingBlock className="py-16" />
                : account.status === "signedIn" && id ? <>
                    {account.publicId === id && <p className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-soft">
                        <span>Така те виждат другите играчи.</span>
                        <a href="#/profile?edit" className="inline-flex min-h-10 items-center font-medium text-gold-400 underline-offset-4 hover:underline">Кой може да я отваря</a>
                    </p>}
                    <PlayerProfile key={id} id={id} />
                </>
                : <div className="mt-8 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-6 py-10 text-center">
                    <h1 className="text-xl font-semibold">Профил на играч</h1>
                    <p className="mx-auto mt-2 max-w-xs text-pretty text-sm leading-6 text-soft">{account.status === "guest" && id
                        ? "Профилите се виждат само от влезли играчи." : "Този профил не е достъпен."}</p>
                    {account.status === "guest" && id && <button type="button" onClick={() => setSignIn(true)}
                        className="mt-5 inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-gold-500 px-8 text-sm font-semibold text-felt-950 transition hover:bg-gold-400">Вход</button>}
                </div>}
            <SiteFooter />
        </div>
        {signIn && account.status === "guest" && <AccountDialog onClose={() => setSignIn(false)} />}
    </main>;
}
