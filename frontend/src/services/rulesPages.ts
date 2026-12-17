// The pre-rendered rules pages (built by the belotruse-site-meta plugin in vite.config.ts).
// They are real addresses, unlike the app's hash routes, so search engines can index them.

export type RulesGame = "belote" | "poker" | "santase";

export interface RulesPage {
    /** Served as <path>index.html; always ends with a slash. */
    path: string;
    title: string;
    description: string;
}

export const rulesPages: Record<RulesGame, RulesPage> = {
    belote: {
        path: "/pravila/belot/",
        title: "Правила на белот — русенски и класически | BelotRuse",
        description: "Пълните правила на белота: цепене и раздаване, обявяване, сила и точки на картите, анонси, белот, капо, контра и точкуване — по русенски и по класически правила."
    },
    poker: {
        path: "/pravila/poker/",
        title: "Правила на покер Texas Hold’em | BelotRuse",
        description: "Правилата на Texas Hold’em в BelotRuse: blinds и вход, залагане, комбинации от най-силна до най-слаба, all-in, странични потове и турнирен формат."
    },
    santase: {
        path: "/pravila/santase/",
        title: "Правила на сантасе (66) | BelotRuse",
        description: "Правилата на сантасе (66) за двама: точки на картите, раздаване, двайсет и четирийсет, смяна на деветката, затваряне, обявяване на 66 и мач до 11."
    }
};
