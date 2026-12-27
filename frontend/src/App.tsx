import { Suspense, useEffect, useState } from "react";
import GameDashboard from "./components/GameDashboard";
import SocialLayer from "./components/SocialLayer";
import AuthPrompt from "./components/AuthPrompt";
import { loadSession } from "./services/session";
import { loadPokerSession } from "./services/pokerSession";
import { loadSantaseSession } from "./services/santaseSession";
import { routeFor } from "./services/routes";
import type { Route } from "./services/routes";
import { useSettings } from "./services/settings";
import { allowedTheme, applyTheme } from "./services/theme";
import { useAccount } from "./services/account";
import { track, trackPage } from "./services/monitoring";
import SiteTopbar from "./components/ui/SiteTopbar";
import ServerWakeup from "./components/ui/ServerWakeup";
import { wakeServer } from "./services/wakeup";
import { language } from "./services/i18n";
import { lazyPage } from "./services/lazyPage";
import { LoadingBlock } from "./components/ui/Loading";

// Every page but the home page is its own chunk, so the first load carries only what it shows.
const BeloteApp = lazyPage(() => import("./BeloteApp"));
const PokerApp = lazyPage(() => import("./PokerApp"));
const SantaseApp = lazyPage(() => import("./SantaseApp"));
const BeloteRules = lazyPage(() => language === "en" ? import("./components/rules/en/BeloteRules") : import("./components/rules/BeloteRules"));
const BeloteLessonPage = lazyPage(() => import("./components/BeloteLessonPage"));
const PokerRules = lazyPage(() => language === "en" ? import("./components/rules/en/PokerRules") : import("./components/rules/PokerRules"));
const SantaseRules = lazyPage(() => language === "en" ? import("./components/rules/en/SantaseRules") : import("./components/rules/SantaseRules"));
const ProfilePage = lazyPage(() => import("./components/ProfilePage"));
const LeaderboardPage = lazyPage(() => import("./components/LeaderboardPage"));
const FriendsPage = lazyPage(() => import("./components/FriendsPage"));
const PlayerPage = lazyPage(() => import("./components/PlayerPage"));
const CupsPage = lazyPage(() => import("./components/CupsPage"));
const PremiumPage = lazyPage(() => import("./components/PremiumPage"));
const LeaguesPage = lazyPage(() => import("./components/LeaguesPage"));
const TablesPage = lazyPage(() => import("./components/TablesPage"));
const PrivacyPolicy = lazyPage(() => language === "en" ? import("./components/legal/en/PrivacyPolicy") : import("./components/legal/PrivacyPolicy"));
const TermsOfUse = lazyPage(() => language === "en" ? import("./components/legal/en/TermsOfUse") : import("./components/legal/TermsOfUse"));
const RefundPolicy = lazyPage(() => language === "en" ? import("./components/legal/en/RefundPolicy") : import("./components/legal/RefundPolicy"));
const CookiePolicy = lazyPage(() => language === "en" ? import("./components/legal/en/CookiePolicy") : import("./components/legal/CookiePolicy"));
const games = { belote: BeloteApp, poker: PokerApp, santase: SantaseApp };

const currentRoute = () => routeFor(window.location.hash);

export default function App() {
    const settings = useSettings();
    const account = useAccount();
    // While the account loads, a saved premium theme stays, so it doesn't flash.
    const { felt, cardBack } = allowedTheme(settings.felt, settings.cardBack, account.premium || account.status === "loading");
    useEffect(() => {
        applyTheme(felt, cardBack);
    }, [felt, cardBack]);

    const [route, setRoute] = useState<Route>(() => {
        if (!window.location.hash && loadPokerSession()) return "poker";
        if (!window.location.hash && loadSantaseSession()) return "santase";
        if (!window.location.hash && loadSession()) return "belote";
        return currentRoute();
    });

    useEffect(() => {
        // Keep older saved rooms reachable when the app opens at its original URL.
        if (!window.location.hash && loadPokerSession()) {
            window.history.replaceState(null, "", "#/poker");
        } else if (!window.location.hash && loadSantaseSession()) {
            window.history.replaceState(null, "", "#/santase");
        } else if (!window.location.hash && loadSession()) {
            window.history.replaceState(null, "", "#/belote");
        }
        const onHashChange = () => setRoute(currentRoute());
        window.addEventListener("hashchange", onHashChange);
        return () => window.removeEventListener("hashchange", onHashChange);
    }, []);

    // Start waking the free-tier API while the player reads the home page.
    useEffect(() => { void wakeServer(); }, []);

    // Once the home page is idle, fetch the game chunks so choosing a game opens at once.
    useEffect(() => {
        if (route !== "dashboard") return;
        const preload = () => Object.values(games).forEach(game => game.preload());
        if ("requestIdleCallback" in window) {
            const id = window.requestIdleCallback(preload, { timeout: 4000 });
            return () => window.cancelIdleCallback(id);
        }
        const id = setTimeout(preload, 2000);
        return () => clearTimeout(id);
    }, [route]);

    useEffect(() => {
        trackPage();
        if (route === "belote" || route === "poker" || route === "santase") track("game_opened", { game: route });
    }, [route]);

    function navigate(destination: Route) {
        window.location.hash = destination === "dashboard" ? "/" : `/${destination}`;
    }

    return <>
        <Suspense fallback={<div className="min-h-dvh"><LoadingBlock className="py-24" /></div>}>{page()}</Suspense>
        <SocialLayer /><AuthPrompt />
    </>;

    function page() {
        if (route === "belote") return <ServerWakeup section="belote"><BeloteApp /></ServerWakeup>;
        if (route === "poker") return <ServerWakeup section="poker"><PokerApp /></ServerWakeup>;
        if (route === "santase") return <ServerWakeup section="santase"><SantaseApp /></ServerWakeup>;
        // The rules screens are also pre-rendered without the app, so the app hands them its own topbar.
        if (route === "belote/rules") return <BeloteRules topbar={<SiteTopbar active="belote" />} />;
        // Runs entirely in the browser, so it never waits for the server to wake up.
        if (route === "belote/learn") return <BeloteLessonPage />;
        if (route === "poker/rules") return <PokerRules topbar={<SiteTopbar active="poker" />} />;
        if (route === "santase/rules") return <SantaseRules topbar={<SiteTopbar active="santase" />} />;
        if (route === "profile") return <ProfilePage onBack={() => navigate("dashboard")} />;
        if (route === "leaderboard") return <LeaderboardPage />;
        if (route === "tables") return <ServerWakeup section="tables"><TablesPage /></ServerWakeup>;
        if (route === "cups") return <ServerWakeup section="cups"><CupsPage /></ServerWakeup>;
        if (route === "leagues") return <ServerWakeup><LeaguesPage /></ServerWakeup>;
        if (route === "premium") return <ServerWakeup><PremiumPage /></ServerWakeup>;
        if (route === "friends") return <FriendsPage />;
        if (route === "player") return <ServerWakeup><PlayerPage /></ServerWakeup>;
        if (route === "privacy") return <PrivacyPolicy />;
        if (route === "terms") return <TermsOfUse />;
        if (route === "refunds") return <RefundPolicy />;
        if (route === "cookies") return <CookiePolicy />;
        return <GameDashboard onPrepare={game => games[game].preload()} />;
    }
}
