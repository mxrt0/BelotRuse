import { renderToStaticMarkup } from "react-dom/server";
import BeloteRules from "./components/rules/BeloteRules";
import PokerRules from "./components/rules/PokerRules";
import type { RulesGame } from "./services/rulesPages";

// Server-side entry for the pre-rendered rules pages. The build loads it through Vite (vite.config.ts),
// so the pages show exactly what the app's rules screens show.
export { rulesPages } from "./services/rulesPages";

export function renderRules(game: RulesGame): string {
    return renderToStaticMarkup(game === "belote" ? <BeloteRules staticPage /> : <PokerRules staticPage />);
}
