import { useEffect, useState } from "react";
import BeloteApp from "./BeloteApp";
import GameDashboard from "./components/GameDashboard";
import PokerApp from "./PokerApp";
import SantaseApp from "./SantaseApp";
import BeloteRules from "./components/rules/BeloteRules";
import PokerRules from "./components/rules/PokerRules";
import SantaseRules from "./components/rules/SantaseRules";
import ProfilePage from "./components/ProfilePage";
import LeaderboardPage from "./components/LeaderboardPage";
import FriendsPage from "./components/FriendsPage";
import SocialLayer from "./components/SocialLayer";
import AuthPrompt from "./components/AuthPrompt";
import { loadSession } from "./services/session";
import { loadPokerSession } from "./services/pokerSession";
import { loadSantaseSession } from "./services/santaseSession";
import PrivacyPolicy from "./components/legal/PrivacyPolicy";
import TermsOfUse from "./components/legal/TermsOfUse";
import CookiePolicy from "./components/legal/CookiePolicy";
import { routeFor } from "./services/routes";
import type { Route } from "./services/routes";
import { useSettings } from "./services/settings";
import { applyTheme } from "./services/theme";
import { track, trackPage } from "./services/monitoring";
import ServerWakeup from "./components/ui/ServerWakeup";
import { wakeServer } from "./services/wakeup";

const currentRoute = () => routeFor(window.location.hash);

export default function App() {
    const { felt, cardBack } = useSettings();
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

    useEffect(() => {
        trackPage();
        if (route === "belote" || route === "poker" || route === "santase") track("game_opened", { game: route });
    }, [route]);

    function navigate(destination: Route) {
        window.location.hash = destination === "dashboard" ? "/" : `/${destination}`;
    }

    return <>{page()}<SocialLayer /><AuthPrompt /></>;

    function page() {
        if (route === "belote") return <ServerWakeup><BeloteApp onHome={() => navigate("dashboard")} /></ServerWakeup>;
        if (route === "poker") return <ServerWakeup><PokerApp onHome={() => navigate("dashboard")} /></ServerWakeup>;
        if (route === "santase") return <ServerWakeup><SantaseApp onHome={() => navigate("dashboard")} /></ServerWakeup>;
        if (route === "belote/rules") return <BeloteRules onBack={() => navigate("belote")} />;
        if (route === "poker/rules") return <PokerRules onBack={() => navigate("poker")} />;
        if (route === "santase/rules") return <SantaseRules onBack={() => navigate("santase")} />;
        if (route === "profile") return <ProfilePage onBack={() => navigate("dashboard")} />;
        const back = () => window.history.length > 1 ? window.history.back() : navigate("dashboard");
        if (route === "leaderboard") return <LeaderboardPage onBack={back} />;
        if (route === "friends") return <FriendsPage onBack={back} />;
        if (route === "privacy") return <PrivacyPolicy onBack={back} />;
        if (route === "terms") return <TermsOfUse onBack={back} />;
        if (route === "cookies") return <CookiePolicy onBack={back} />;
        return <GameDashboard onChooseBelote={() => navigate("belote")} onChoosePoker={() => navigate("poker")} onChooseSantase={() => navigate("santase")} />;
    }
}
