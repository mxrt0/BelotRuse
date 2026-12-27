import type { ReactNode } from "react";
import RulesLayout from "../RulesLayout";
import { englishRulesPages } from "../../../services/rulesPages";
import { CardRow, Example, Fact, HandList, Prose, Questions, Table, Term } from "../RulesParts";
import type { HandName } from "../RulesParts";

// The English twin of ../PokerRules.tsx. Change both together; tests/i18n.test.mjs checks that they carry the same numbers.

const sections = [
    { id: "goal", title: "Goal and table" },
    { id: "blinds", title: "Dealer and blinds" },
    { id: "ante", title: "Playing with an ante" },
    { id: "streets", title: "How a hand goes" },
    { id: "actions", title: "Actions" },
    { id: "hands", title: "Hands" },
    { id: "pots", title: "The pot and splitting it" },
    { id: "room", title: "Table, time and bots" },
    { id: "faq", title: "Questions" }
] as const;

const questions = [
    { q: "Is it played for real money?", a: "No. Chips count only for the current game and can't be bought or exchanged." },
    { q: "What is the difference between Texas Hold’em and Ante?", a: "In Texas Hold’em two players post blinds before the deal. In Ante there are no blinds: everyone pays the same ante." },
    { q: "How many people can play?", a: "Two to six. Bots can take the empty seats." },
    { q: "How do you win?", a: "Be the last one with chips. Each time someone is knocked out, the blinds or the ante double." }
];

type SectionId = typeof sections[number]["id"];

const c = (rank: string, suit: string) => ({ rank, suit });

const hands: Record<HandName, string> = {
    "Royal flush": "10, J, Q, K and A of one suit, the strongest hand",
    "Straight flush": "five cards in a row of one suit",
    "Four of a kind": "four cards of the same rank",
    "Full house": "three of a kind plus a pair",
    "Flush": "five cards of one suit, not in a row",
    "Straight": "five cards in a row of different suits",
    "Three of a kind": "three cards of the same rank",
    "Two pair": "two different pairs",
    "Pair": "two cards of the same rank",
    "High card": "none of the above: the highest card decides"
};

function content(id: SectionId): ReactNode {
    switch (id) {
        case "goal": return <Prose>
            <p>The game is <strong>Texas Hold’em</strong> with blinds or <strong>with an ante</strong>, as the host chooses. <strong>Two to six</strong> players sit at the table, each with the same number of starting chips.</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="2–6" label="players" />
                <Fact value="2" label="hole cards" />
                <Fact value="5" label="community cards" />
            </div>
            <p>Everyone gets <strong>two hole cards</strong> that only they can see. <strong>Five community cards</strong> are opened on the table step by step. Your hand is the best five of these seven cards.</p>
            <p>A player without chips is <strong>out</strong>. The last player with chips wins.</p>
        </Prose>;
        case "blinds": return <Prose>
            <p>The <strong>dealer</strong> button (D) moves one seat after every hand. The two players after it post forced bets before seeing their cards:</p>
            <ul className="list-disc space-y-2 pl-5">
                <li><Term>Small blind</Term>: the player after the dealer.</li>
                <li><Term>Big blind</Term>: the next player, twice the small blind.</li>
                <li>With two players left, the dealer posts the small blind.</li>
            </ul>
            <p><strong>Blinds go up.</strong> Each time a player is knocked out they <strong>double</strong>. With two players left they also double <strong>every 3 minutes</strong>. New blinds start with the next hand, never in the middle of one.</p>
            <Example title="Example with six players and a small blind of 25">
                Play starts at 25 / 50. After the first knockout it is 50 / 100, after the second 100 / 200. With two players left the clock starts, and every 3 minutes the blinds double again.
            </Example>
        </Prose>;
        case "ante": return <Prose>
            <p>In the ante game (the <Term>Ante</Term> option) there are no blinds. When the cards are dealt, <strong>every player pays the same ante</strong> straight into the pot. Anyone without enough pays what they have and is <Term>All-in</Term>.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>The dealer button moves one seat after every hand. The player after the dealer acts first, both <Term>Preflop</Term> and later.</li>
                <li>The ante isn’t a bet to match, so you can <Term>Check</Term> <Term>Preflop</Term>. The smallest bet is <strong>twice the ante</strong>.</li>
                <li>After the ante the hand goes on like ordinary Hold’em: the same rounds, actions and hands.</li>
                <li><strong>The ante goes up</strong> like blinds: it doubles with each knockout and, with two players left, every 3 minutes, starting with the next hand.</li>
            </ul>
            <Example title="Example with six players, 200 chips each and an ante of 5">
                Everyone pays 5, so the pot starts at 30. The smallest bet is 10. After the first knockout the ante becomes 10, then 20.
            </Example>
        </Prose>;
        case "streets": return <Prose>
            <p>A hand has four rounds of betting. In each one, players act in turn until everyone still in has put in the same amount.</p>
            <Table head={["Round", "What happens"]} rows={[
                [<Term>Preflop</Term>, "The hole cards are dealt. The player after the big blind acts first (with an ante, the player after the dealer)."],
                [<Term>Flop</Term>, "Three community cards are opened."],
                [<Term>Turn</Term>, "A fourth community card is opened."],
                [<Term>River</Term>, "The fifth community card is opened."],
                [<Term>Showdown</Term>, "The players still in show their cards. The best five win."]
            ]} />
            <p>After <Term>Preflop</Term>, the first player still in after the dealer acts first. If everyone but one folds, that player takes the pot at once without showing cards.</p>
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-felt-700 bg-felt-900/70 p-4">
                <div>
                    <p className="mb-1.5 text-xs text-muted">Your cards</p>
                    <CardRow size="large" cards={[c("Ace", "Hearts"), c("King", "Hearts")]} />
                </div>
                <div>
                    <p className="mb-1.5 text-xs text-muted">Community cards</p>
                    <CardRow size="large" cards={[c("Queen", "Hearts"), c("Jack", "Hearts"), c("Two", "Clubs"), c("Ten", "Hearts"), c("Seven", "Spades")]} />
                </div>
                <p className="basis-full text-sm text-slate-200">The A and K of hearts with the Q, J and 10 of hearts on the table make a <strong>Royal flush</strong>.</p>
            </div>
        </Prose>;
        case "actions": return <Prose>
            <p>When it is your turn, the buttons below show what you can do:</p>
            <Table head={["Action", "Meaning"]} rows={[
                [<Term>Fold</Term>, "You give up the hand and lose what you have already bet."],
                [<Term>Check</Term>, "You go on without betting, only when there is nothing to call."],
                [<Term>Call</Term>, "You match the highest bet of the round."],
                [<Term>Bet</Term>, "The first bet in a round where nobody has bet yet."],
                [<Term>Raise</Term>, "You go above the current bet."],
                [<Term>All-in</Term>, "You bet all your chips."]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>The smallest bet equals the big blind (with an ante, twice the ante). Every raise must be at least as big as the previous raise in the round. If you don’t have enough chips, you can always go <Term>All-in</Term>.</li>
                <li>Pick the amount with the chips (<strong>+25, +50…</strong>, depending on the blinds), with the <strong>−</strong> and <strong>+</strong> buttons, or with the shortcuts <strong>Min</strong>, <strong>½ pot</strong>, <strong>Pot</strong> and <Term>All-in</Term>.</li>
            </ul>
        </Prose>;
        case "hands": return <Prose>
            <p>From strongest to weakest. When two hands are of the same kind, the higher cards in it decide, and then the other cards of the five.</p>
            <HandList descriptions={hands} />
            <p className="text-sm text-muted">The ace is the highest card but can also be the lowest in a row: A-2-3-4-5 is the weakest <span lang="en">Straight</span>.</p>
        </Prose>;
        case "pots": return <Prose>
            <p>All bets go into the <strong>pot</strong>. At the <Term>Showdown</Term> it goes to the player with the best five from their own two and the five community cards. You don’t have to use any of your hole cards.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>With <strong>equal hands</strong> the pot is split evenly. A leftover chip goes to the first winner after the dealer.</li>
                <li>A player who is <Term>All-in</Term> can win from each opponent only as much as they bet themselves. The rest forms a <strong>side pot</strong> that only the others play for.</li>
            </ul>
            <Example title="Example of a side pot">
                Ana is all-in with 100. Boris and Vicky bet 300 each. The main pot is 300 (100 from each of the three), and all three play for it. The side pot is 400, and only Boris and Vicky play for it.
            </Example>
        </Prose>;
        case "room": return <Prose>
            <p><strong>Table.</strong> The host creates the table and gives its code to the others. Before the game they choose the variant (<Term>Texas Hold’em</Term> or <Term>Ante</Term>), the starting chips and the <Term>Small blind</Term> or the ante, and can put bots in the empty seats.</p>
            <p><strong>Time.</strong> There are 30 seconds for every turn. When they run out, the game does a <Term>Check</Term> if it can, otherwise a <Term>Fold</Term>.</p>
            <p><strong>Leaving.</strong> Whoever leaves during the game folds the current hand and is out. If the host leaves, another player becomes the host.</p>
            <p><strong>The end.</strong> When one player with chips is left, the game ends. If everyone presses “Rematch”, a new one starts with the same chips and stakes.</p>
        </Prose>;
        case "faq": return <Questions items={questions} />;
    }
}

export default function PokerRules({ topbar, staticPage }: { topbar?: ReactNode; staticPage?: boolean }) {
    return <RulesLayout sections={sections} render={content} topbar={topbar} staticPage={staticPage} section="poker"
        playLabel="Play poker online" playHref="/en/#/poker" pageHref={englishRulesPages.poker.path}
        title="Poker: Texas Hold’em" intro="The rules at our tables, from the blinds and the ante to splitting the pot." />;
}
