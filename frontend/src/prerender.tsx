import { renderToStaticMarkup } from "react-dom/server";
import BeloteRules from "./components/rules/BeloteRules";
import EnglishBeloteRules from "./components/rules/en/BeloteRules";
import EnglishPokerRules from "./components/rules/en/PokerRules";
import EnglishSantaseRules from "./components/rules/en/SantaseRules";
import PokerRules from "./components/rules/PokerRules";
import SantaseRules from "./components/rules/SantaseRules";
import { language } from "./services/i18n";
import type { RulesGame } from "./services/rulesPages";

// Server-side entry for the pre-rendered rules pages. The build loads it through Vite (vite.config.ts),
// so the pages show exactly what the app's rules screens show; once per language, with the English texts set before the second.
const screens = language === "en"
    ? { belote: EnglishBeloteRules, poker: EnglishPokerRules, santase: EnglishSantaseRules }
    : { belote: BeloteRules, poker: PokerRules, santase: SantaseRules };

export function renderRules(game: RulesGame): string {
    const Screen = screens[game];
    return renderToStaticMarkup(<Screen staticPage />);
}
