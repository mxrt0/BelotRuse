import { useEffect, useState } from "react";
import { useAccount } from "../services/account";
import { playerIdFromHash } from "../services/players";
import PlayerProfile from "./PlayerProfile";
import { LoadingBlock } from "./ui/Loading";
import EmptyState, { SignInCard } from "./ui/EmptyState";
import SiteFooter from "./ui/SiteFooter";
import SiteTopbar from "./ui/SiteTopbar";
import { t } from "../services/i18n";

/** #/player?id=…: a player's public page. Only signed-in players can open one. */
export default function PlayerPage() {
    const account = useAccount();
    const [id, setId] = useState(() => playerIdFromHash(window.location.hash));
    // A link to another player while this page is open.
    useEffect(() => {
        const follow = () => setId(playerIdFromHash(window.location.hash));
        window.addEventListener("hashchange", follow);
        return () => window.removeEventListener("hashchange", follow);
    }, []);
    useEffect(() => { window.scrollTo(0, 0); }, [id]);

    return <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-16 text-ink">
        <SiteTopbar />
        <div className="mx-auto max-w-md px-4 pt-6 sm:max-w-2xl sm:px-7 lg:max-w-4xl">
            {account.status === "loading" ? <LoadingBlock className="py-16" />
                : account.status === "signedIn" && id ? <>
                    {account.publicId === id && <p className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-soft">
                        <span>{t("Така те виждат другите играчи.")}</span>
                        <a href="#/profile?edit" className="inline-flex min-h-10 items-center font-medium text-gold-400 underline-offset-4 hover:underline">{t("Избери кой да я вижда")}</a>
                    </p>}
                    <PlayerProfile key={id} id={id} />
                </>
                : account.status === "guest" && id
                    ? <SignInCard heading="h1" title={t("Профил на играч")} text={t("Влез, за да видиш профила.")} />
                    : <EmptyState heading="h1" title={t("Този профил не е достъпен")} />}
            <SiteFooter />
        </div>
    </main>;
}
