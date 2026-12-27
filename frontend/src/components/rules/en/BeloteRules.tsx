import type { ReactNode } from "react";
import SuitIcon from "../../SuitIcon";
import RulesLayout from "../RulesLayout";
import { englishRulesPages } from "../../../services/rulesPages";
import { Example, Fact, Fan, Prose, Questions, RankLadder, Table } from "../RulesParts";
import { noTrumpCapotPoints, ruleSetScoring } from "../../../services/ruleSets";

// The English twin of ../BeloteRules.tsx, with a section on where Ruse rules come from. Change both together;
// tests/i18n.test.mjs checks that they carry the same numbers.

const sections = [
    { id: "goal", title: "Goal and teams" },
    { id: "ruse", title: "What are Ruse rules?" },
    { id: "deal", title: "Cutting and dealing" },
    { id: "bidding", title: "Bidding" },
    { id: "cards", title: "Card ranks and points" },
    { id: "play", title: "Playing the tricks" },
    { id: "declarations", title: "Declarations and belote" },
    { id: "scoring", title: "Scoring" },
    { id: "classic", title: "Classic rules: the differences" },
    { id: "house", title: "Rule settings" },
    { id: "table", title: "Laying down, time and bots" },
    { id: "faq", title: "Questions" }
] as const;

const questions = [
    { q: "Ruse, Classic or Custom rules?", a: "Ruse has kertik, a 44 : 0 capot in No Trumps and 400 points for four aces. Classic has no kertik and no four aces, and its No Trumps capot is 35 : 0. With Custom, the host changes each of the three separately." },
    { q: "Which rules does a quick game use?", a: "Always Ruse." },
    { q: "Do matches count towards ratings?", a: "Yes, if the match started without bots and the rules are Ruse or Classic with no changes. Only players with an account have a rating." },
    { q: "What happens if someone leaves?", a: "A bot takes their seat and the game goes on. Whoever left gets a loss. For the others a win counts and a loss doesn't. A new player can replace the bot with the table code." }
];

type SectionId = typeof sections[number]["id"];

function content(id: SectionId): ReactNode {
    switch (id) {
        case "goal": return <Prose>
            <p>Belote is a trick-taking game for <strong>four players</strong> in two teams. Partners sit opposite each other. It uses <strong>32 cards</strong>: seven to ace in every suit.</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="151" label="points to win" />
                <Fact value="32" label="cards" />
                <Fact value="8" label="tricks per deal" />
            </div>
            <p>The match goes to the first team to reach <strong>151 points</strong> while <strong>ahead</strong> of the other. If the scores are level, play goes on. A match can't end on a <strong>hanging deal</strong> or on a <strong>capot</strong>: another deal always follows.</p>
        </Prose>;
        case "ruse": return <Prose>
            <p><strong>Ruse</strong> is a city on the Danube in Bulgaria. Belote is hugely popular in Bulgaria, and Ruse rules are the way it is scored at tables there. The cards, the bidding and the play are the usual ones. Three things differ:</p>
            <ul className="list-disc space-y-2 pl-5">
                <li><strong>Kertik</strong>: a penalty. A team that fails its contract, or takes no trick at all, loses points instead of just scoring nothing.</li>
                <li>A bigger <strong>capot in No Trumps</strong>: taking every trick there is worth more.</li>
                <li><strong>Four aces in No Trumps</strong> bring a bonus.</li>
            </ul>
            <p>To play without them, choose <strong>Classic</strong> rules when you create a table.</p>
        </Prose>;
        case "deal": return <Prose>
            <p>Play goes <strong>anticlockwise</strong>. The dealer changes every deal.</p>
            <p>The player <strong>before</strong> the dealer cuts the deck by choosing a card. They have 15 seconds, or the deck is cut at a random place.</p>
            <p>Everyone gets <strong>5 cards</strong> (3 + 2), then comes the bidding, and after it <strong>3 more cards</strong>, 8 in all. The player <strong>after</strong> the dealer bids first and plays first.</p>
        </Prose>;
        case "bidding": return <Prose>
            <p>In turn, each player says <strong>pass</strong> or makes a bid higher than the current one. From lowest to highest:</p>
            <ol className="flex flex-wrap items-center gap-1.5 text-sm" aria-label="Bids from lowest to highest">
                {["Clubs", "Diamonds", "Hearts", "Spades"].map(suit => (
                    <li key={suit} className="flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 font-semibold text-felt-950">
                        <SuitIcon suit={suit} colored className="size-3.5" />{suit}
                    </li>
                ))}
                <li className="rounded-full bg-paper px-3 py-1 font-semibold text-felt-950">No Trumps</li>
                <li className="rounded-full bg-gold-500 px-3 py-1 font-semibold text-felt-950">All Trumps</li>
            </ol>
            <ul className="list-disc space-y-2 pl-5">
                <li>A bid followed by <strong>three passes</strong> in a row stands.</li>
                <li>If all four pass without a bid, the cards are <strong>cut and dealt again</strong>.</li>
                <li><strong>Double (×2)</strong> can be said by the team against the last bid.</li>
                <li><strong>Redouble (×4)</strong> can be said by the bidding team after a double.</li>
                <li>A new, higher bid cancels the double and redouble.</li>
            </ul>
        </Prose>;
        case "cards": return <Prose>
            <p>When a suit is bid, it becomes <strong>trumps</strong>. In <strong>All Trumps</strong> every suit is trumps, and in <strong>No Trumps</strong> none is.</p>
            <div className="grid gap-3 md:grid-cols-2">
                <RankLadder title="Trumps" trump suit="Hearts" />
                <RankLadder title="Not trumps" suit="Spades" />
            </div>
            <p>The last trick brings <strong>10 more points</strong>. Points in a whole deal:</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="162" label="a suit" />
                <Fact value="258" label="All Trumps" />
                <Fact value="260" label="No Trumps (×2)" />
            </div>
            <p className="text-sm text-muted">In No Trumps the points from cards and the last trick are doubled.</p>
        </Prose>;
        case "play": return <Prose>
            <p>The player after the dealer starts the first trick; whoever wins a trick starts the next. The first card can be any card.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>You must <strong>follow suit</strong> if you can.</li>
                <li>When <strong>trumps</strong> are led (any suit in All Trumps), you must play <strong>higher</strong> than the best card on the table if you can, even if your partner is winning the trick.</li>
                <li>If you can’t follow suit and a suit is trumps:
                    <ul className="mt-2 list-[circle] space-y-1.5 pl-5">
                        <li>if your <strong>partner</strong> is winning the trick, play anything;</li>
                        <li>otherwise you must <strong>trump</strong> it, if you have a trump;</li>
                        <li>if an opponent has already trumped, you must <strong>play a higher trump</strong> if you can. If not, play anything.</li>
                    </ul>
                </li>
                <li>In No Trumps and All Trumps, if you can’t follow suit, play anything.</li>
            </ul>
            <p className="text-sm text-muted">The game shows only the cards you can play.</p>
        </Prose>;
        case "declarations": return <Prose>
            <p>Declarations are made with <strong>your first card</strong> of the deal. In <strong>No Trumps there are no declarations and no belote</strong>, only <strong>four aces</strong> (see “Scoring”).</p>
            <Fan label="Example: a tierce in hearts: seven, eight, nine" cards={[{ suit: "Hearts", rank: "Seven" }, { suit: "Hearts", rank: "Eight" }, { suit: "Hearts", rank: "Nine" }]} />
            <Table head={["Run of cards in one suit", "Points"]} rows={[
                ["Tierce: 3 cards", 20],
                ["Fifty: 4 cards", 50],
                ["Hundred: 5 or more cards", 100]
            ]} />
            <Table head={["Four of a kind", "Points"]} rows={[
                ["Four jacks", 200],
                ["Four nines", 150],
                ["Four aces, tens, kings or queens", 100],
                ["Sevens and eights", "—"]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>Runs go 7, 8, 9, 10, J, Q, K, A. One card can’t be in two declarations.</li>
                <li>Only the team with the <strong>best</strong> run scores for runs (the longer one or, at equal length, the one with the higher card), but it scores all the runs it declared. The same goes for four of a kind.</li>
            </ul>
            <Fan label="Example: belote, the king and queen of trumps" cards={[{ suit: "Spades", rank: "King" }, { suit: "Spades", rank: "Queen" }]} />
            <p><strong>Belote</strong> is the king and queen of trumps (of any suit in All Trumps) and brings <strong>20 points</strong>. It is said when you play the first of the two while still holding the other. Belote doesn’t compete with the other declarations.</p>
        </Prose>;
        case "scoring": return <Prose>
            <p>A team’s points are its cards, the last trick, declarations and belotes. The bidding team <strong>makes</strong> its contract if it has <strong>more points</strong> than the other team.</p>
            <Table head={["Result", "What is written down"]} rows={[
                ["Made", "Each team: its own points ÷ 10"],
                ["Failed", "The opponents: everything; the bidders: −10 (No Trumps −20)"],
                ["Hanging (equal points)", "The defenders: half; the rest hangs"],
                ["Doubled / redoubled", "The winners: everything ×2 / ×4; the others: kertik ×2 / ×4"]
            ]} />
            <ul className="list-disc space-y-2 pl-5">
                <li><strong>Kertik</strong> is the minus written against a team that fails or is capoted.</li>
                <li>Points are divided by 10 and rounded (5 and above goes up). In All Trumps, if both scores end in 4, the smaller one is rounded up: 124 : 134 becomes 13 : 13. With a suit as trumps, if both end in 5 or more, only the one with the larger last digit is rounded up: 65 : 97 becomes 6 : 10 (if the digits are equal, the smaller score).</li>
                <li><strong>Hanging</strong> points go to the winner of the next decisive deal. With a double or redouble the whole deal hangs.</li>
                <li><strong>Capot</strong> (all 8 tricks): +90 points (No Trumps +180). The team without a single trick writes nothing and gets an extra kertik of −10 (No Trumps −20), multiplied by the double.</li>
                <li>In <strong>No Trumps</strong>, a player who plays all four aces brings their team <strong>+400 points</strong>. They can declare it as four of a kind with their first card, but the 400 points count even without declaring.</li>
            </ul>
            <Example title="Example: clubs bid and failed">
                The bidders collect 70, the opponents 92. The opponents write (70 + 92) ÷ 10 = <strong>16</strong> and the bidders <strong>−10</strong>.
            </Example>
            <Example title="Example: a hanging deal">
                At 106 : 106 the total is 212 → 21 points. The defenders write <strong>10</strong>, and <strong>11</strong> hang until the next decisive deal.
            </Example>
        </Prose>;
        case "classic": {
            const ruse = ruleSetScoring.ruse;
            const classic = ruleSetScoring.classic;
            const minus = (value: number) => value ? `−${value}` : "none";
            return <Prose>
                <p>The host picks the table’s rules before the game starts: <strong>Ruse</strong> or <strong>Classic</strong>. Bidding, trick play, declarations outside No Trumps, rounding, hanging points and the 151 target are the same. Quick games always use Ruse rules.</p>
                <Table head={["", "Ruse", "Classic"]} rows={[
                    ["Kertik for a failed contract", minus(ruse.failedKertik), minus(classic.failedKertik)],
                    ["Kertik for failing in No Trumps", minus(ruse.failedNoTrumpKertik), minus(classic.failedNoTrumpKertik)],
                    ["Kertik when doubled / redoubled", "×2 / ×4", "none"],
                    ["Extra kertik for a capot", minus(ruse.capotKertik), minus(classic.capotKertik)],
                    ["Capot in No Trumps", `+${ruse.noTrumpCapotBonus} (${noTrumpCapotPoints("ruse")} : 0)`, `+${classic.noTrumpCapotBonus} (${noTrumpCapotPoints("classic")} : 0)`],
                    ["Four aces in No Trumps", `+${ruse.fourAcesNoTrump}`, "not counted"]
                ]} />
                <p>With Classic rules there are no declarations at all in No Trumps. A team without a single trick still writes nothing.</p>
                <Example title="Example: clubs bid and failed, Classic">
                    The bidders collect 70, the opponents 92. The opponents write (70 + 92) ÷ 10 = <strong>16</strong> and the bidders <strong>0</strong>.
                </Example>
            </Prose>;
        }
        case "house": return <Prose>
            <p>Every town and every group of friends plays a little differently. After choosing Ruse or Classic, the host can change three rules one by one in “Rule settings”:</p>
            <ul className="list-disc space-y-1 pl-5">
                <li><strong>Kertik</strong>: on or off. Off means no penalty for failing or for a capot, as in Classic rules.</li>
                <li><strong>Four aces in No Trumps</strong>: whether they count (+{ruleSetScoring.ruse.fourAcesNoTrump}) or not.</li>
                <li><strong>No Trumps capot</strong>: {noTrumpCapotPoints("ruse")} : 0 or {noTrumpCapotPoints("classic")} : 0.</li>
            </ul>
            <p>Everything else stays as in the chosen rules. A table with a changed rule is marked <strong>“Custom”</strong>; its matches stay in your history but don’t count towards ratings. Quick games always use Ruse rules.</p>
        </Prose>;
        case "table": return <Prose>
            <p><strong>Laying down.</strong> If at the start of a trick (after the first) it is certain that you will take all the remaining ones, whatever the others play, you can press <strong>“Lay down!”</strong>. Everyone’s cards are shown for 4 seconds and the deal is finished. It isn’t possible while someone holds a belote they haven’t said.</p>
            <p><strong>Time.</strong> There are 15 seconds for the cut. The host picks the time per turn. When it runs out, you pass or your first allowed card is played.</p>
            <p><strong>Bots.</strong> The host can put bots in empty seats and pick their level: easy, normal or hard. The hard one plays out more possibilities for every card and judges its hand by the real scoring, made or failed. If a player leaves, a bot takes their seat and the game goes on, but it is a loss for whoever left; if a player loses connection, the bot plays for them until they return. With the table code a new player can take a bot’s seat during the game.</p>
        </Prose>;
        case "faq": return <Questions items={questions} />;
    }
}

export default function BeloteRules({ topbar, staticPage }: { topbar?: ReactNode; staticPage?: boolean }) {
    return <RulesLayout sections={sections} render={content} topbar={topbar} staticPage={staticPage} section="belote"
        playLabel="Play Belote online" playHref="/en/#/belote"
        extra={<p className="mt-3 text-sm text-soft">Never played before? <a href="/en/#/belote/learn" className="font-medium text-gold-400 underline underline-offset-4">Start with the short lesson</a>.</p>} pageHref={englishRulesPages.belote.path}
        title="Belote rules" intro="How the game counts the points, from the bidding to the last trick. These are the Ruse rules; Classic differs only in the scoring." />;
}
