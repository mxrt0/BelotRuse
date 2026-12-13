import { useEffect, useState } from "react";
import BeloteApp from "./BeloteApp";
import GameDashboard from "./components/GameDashboard";
import PokerApp from "./PokerApp";
import BeloteRules from "./components/rules/BeloteRules";
import PokerRules from "./components/rules/PokerRules";
import ProfilePage from "./components/ProfilePage";
import LeaderboardPage from "./components/LeaderboardPage";
import { loadSession } from "./services/session";
import { loadPokerSession } from "./services/pokerSession";
import { hashRoute } from "./services/invite";
import { useSettings } from "./services/settings";
import { applyTheme } from "./services/theme";

type GameRoute = "dashboard" | "belote" | "poker" | "belote/rules" | "poker/rules" | "profile" | "leaderboard";

function currentRoute(): GameRoute {
    const route = hashRoute(window.location.hash);
    if (route === "#/belote") return "belote";
    if (route === "#/poker") return "poker";
    // Each game keeps its own rules; the old shared link opens the Belote rules.
    if (route === "#/belote/rules" || route === "#/rules") return "belote/rules";
    if (route === "#/poker/rules") return "poker/rules";
    if (route === "#/profile") return "profile";
    if (route === "#/leaderboard") return "leaderboard";
    return "dashboard";
}

export default function App() {
    const { felt, cardBack } = useSettings();
    useEffect(() => {
        applyTheme(felt, cardBack);
    }, [felt, cardBack]);

    const [route, setRoute] = useState<GameRoute>(() => {
        if (!window.location.hash && loadPokerSession()) return "poker";
        if (!window.location.hash && loadSession()) return "belote";
        return currentRoute();
    });

    useEffect(() => {
        // Keep older saved rooms reachable when the app opens at its original URL.
        if (!window.location.hash && loadPokerSession()) {
            window.history.replaceState(null, "", "#/poker");
        } else if (!window.location.hash && loadSession()) {
            window.history.replaceState(null, "", "#/belote");
        }
        const onHashChange = () => setRoute(currentRoute());
        window.addEventListener("hashchange", onHashChange);
        return () => window.removeEventListener("hashchange", onHashChange);
    }, []);

    function navigate(destination: GameRoute) {
        window.location.hash = destination === "dashboard" ? "/" : `/${destination}`;
    }

    if (route === "belote") return <BeloteApp onHome={() => navigate("dashboard")} />;
    if (route === "poker") return <PokerApp onHome={() => navigate("dashboard")} />;
    if (route === "belote/rules") return <BeloteRules onBack={() => navigate("belote")} />;
    if (route === "poker/rules") return <PokerRules onBack={() => navigate("poker")} />;
    if (route === "profile") return <ProfilePage onBack={() => navigate("dashboard")} />;
    if (route === "leaderboard") return <LeaderboardPage onBack={() => window.history.length > 1 ? window.history.back() : navigate("dashboard")} />;
    return <GameDashboard onChooseBelote={() => navigate("belote")} onChoosePoker={() => navigate("poker")} />;
}
