import type { ReactNode } from "react";
import RulesLayout from "../RulesLayout";
import { englishRulesPages } from "../../../services/rulesPages";
import { Example, Fact, Fan, Prose, Questions, Table } from "../RulesParts";

// The English twin of ../SantaseRules.tsx. Change both together; tests/i18n.test.mjs checks that they carry the same numbers.

const sections = [
    { id: "cards", title: "Cards and points" },
    { id: "deal", title: "Dealing" },
    { id: "open", title: "Playing with an open deck" },
    { id: "marriages", title: "Twenty and forty" },
    { id: "nine", title: "Swapping the nine" },
    { id: "closing", title: "Closing" },
    { id: "declare", title: "Sixty-six" },
    { id: "match", title: "Match, time and bots" },
    { id: "faq", title: "Questions" }
] as const;

const questions = [
    { q: "What is Santase?", a: "The Bulgarian name for Sixty-six (66), a game for two with 24 cards: with 20 and 40 for marriages, closing, and a match to 11 points." },
    { q: "Can I play against a bot?", a: "Yes. The host picks an easy, normal or hard bot." },
    { q: "Do matches count on the leaderboard?", a: "Yes, when two people play. Matches against a bot don't count." },
    { q: "What happens when time runs out?", a: "Your lowest allowed card is played. The game doesn't declare or close for you." }
];

type SectionId = typeof sections[number]["id"];
const c = (rank: string, suit: string) => ({ rank, suit });

function content(id: SectionId): ReactNode {
    switch (id) {
        case "cards": return <Prose>
            <p>Santase, known elsewhere as Sixty-six, is a game for <strong>two</strong> with <strong>24 cards</strong>: 9, jack, queen, king, 10 and ace in every suit. The goal of a deal is to collect <strong>66 points</strong> from the cards you take and your marriages, and to say so in time.</p>
            <div className="grid grid-cols-3 gap-2">
                <Fact value="2" label="players" />
                <Fact value="66" label="for the deal" />
                <Fact value="11" label="for the match" />
            </div>
            <Table head={["Card", "Points"]} rows={[["Ace", 11], ["10", 10], ["King", 4], ["Queen", 3], ["Jack", 2], ["9", 0]]} />
            <p>The whole deck is worth <strong>120 points</strong>. Cards rank as they score: ace, 10, king, queen, jack, 9. Any trump beats any card that isn’t a trump.</p>
            <Fan label="The cards from strongest to weakest" cards={[c("Ace", "Hearts"), c("Ten", "Hearts"), c("King", "Hearts"), c("Queen", "Hearts"), c("Jack", "Hearts"), c("Nine", "Hearts")]} />
        </Prose>;
        case "deal": return <Prose>
            <p>Each player gets <strong>3 cards</strong>, then one card is turned up: it shows the <strong>trump suit</strong> and stays face up under the deck. Then each player gets 3 more.</p>
            <p>The other 11 cards and the turned-up trump form the <strong>deck</strong>. The player who isn’t dealing starts. The loser of a deal deals the next one. The first dealer of a match is chosen at random.</p>
        </Prose>;
        case "open": return <Prose>
            <p>While the deck is open, you can play <strong>any card</strong>: you don’t have to follow suit or trump.</p>
            <p>Whoever wins the trick <strong>draws first</strong> from the deck, then the other player draws. The last card drawn is the turned-up trump, so it goes to the loser of that trick. The winner of a trick starts the next one.</p>
        </Prose>;
        case "marriages": return <Prose>
            <p>A king and queen of one suit in your hand are a <strong>marriage</strong>. In trumps it is worth <strong>40</strong>, in any other suit <strong>20</strong>.</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>Only the player about to start a trick can declare it, and must then play the king or queen of that suit.</li>
                <li>The points count only once you have taken a trick. Until then they wait.</li>
                <li>You can declare at any time in the deal, also after closing and when the deck has run out.</li>
            </ul>
            <Example title="Example">
                Spades are trumps. You have the king and queen of hearts and it is your turn to start. You say “twenty” and play the queen. If you have no trick yet, your twenty counts from the first one you take.
            </Example>
        </Prose>;
        case "nine": return <Prose>
            <p>If you have the <strong>nine of trumps</strong>, you can swap it for the turned-up trump under the deck. You can do it only when it is your turn to start a trick, you already have a trick, and the deck isn’t closed and holds more than 2 cards.</p>
        </Prose>;
        case "closing": return <Prose>
            <p>When it is your turn to start a trick, before playing a card, you can <strong>close</strong> the deck. This is possible while it holds at least 4 cards (with the turned-up trump). After that nobody draws.</p>
            <p>Once the deck is closed or runs out, play becomes <strong>strict</strong>:</p>
            <ul className="list-disc space-y-2 pl-5">
                <li>you follow suit, and win the trick if you can;</li>
                <li>if you can’t follow suit, you play a trump if you have one;</li>
                <li>otherwise you play any card.</li>
            </ul>
            <p>Whoever closes <strong>must reach 66</strong>. If they don’t, the opponent gets 3 points.</p>
        </Prose>;
        case "declare": return <Prose>
            <p>When it is your turn to start a trick and you have at least one trick, you can declare that you have <strong>66</strong>. The cards you have taken and the marriages that count are added up. The deal ends at once.</p>
            <Table head={["Your opponent has", "You get"]} rows={[["33 points or more", 1], ["under 33 points", 2], ["no tricks", 3]]} />
            <ul className="list-disc space-y-2 pl-5">
                <li>If you declare 66 without having it, your opponent gets <strong>3</strong>.</li>
                <li>If one player closed the deck and the other declares 66, that player gets 3.</li>
                <li>If the deck was closed and the cards run out with nobody declaring, whoever closed scores by the table if they have 66. If not, the opponent gets 3.</li>
                <li>If the deck runs out without being closed, the last trick brings <strong>+10</strong>. If nobody has declared by the end, the winner of the last trick wins the deal and scores by the table.</li>
            </ul>
            <Example title="Example">
                You have 58 and it is your turn to start, with the king and queen of diamonds; clubs are trumps. You declare twenty and now have 78. You say “66”: your opponent has 40, so you get 1 point.
            </Example>
        </Prose>;
        case "match": return <Prose>
            <p><strong>Match.</strong> The first to collect <strong>11 points</strong> from deals wins.</p>
            <p><strong>Table.</strong> The host creates the table and sends the code to a friend, or adds a bot: easy, normal or hard. A quick game finds an opponent and, if nobody comes within 20 seconds, brings a normal bot.</p>
            <p><strong>Time.</strong> The host picks from 10 to 60 seconds per turn. When it runs out, your lowest allowed card is played. The game then doesn’t declare, swap the nine, close or say 66.</p>
            <p><strong>Leaving.</strong> If you leave during a match with another person, the match ends and is a loss for you. If that happens before the end of the first deal, the match doesn’t count for the other player. If your opponent has been offline for more than a minute, you can leave without a loss. Matches without bots count on the leaderboard.</p>
            <p><strong>Bots</strong> know only what a careful player would: their own cards, the turned-up trump, how many cards the deck holds, the cards played and what was declared.</p>
        </Prose>;
        case "faq": return <Questions items={questions} />;
    }
}

export default function SantaseRules({ topbar, staticPage }: { topbar?: ReactNode; staticPage?: boolean }) {
    return <RulesLayout sections={sections} render={content} topbar={topbar} staticPage={staticPage} section="santase"
        playLabel="Play Santase online" playHref="/en/#/santase" pageHref={englishRulesPages.santase.path}
        title="Santase (66)" intro="The two-player rules at our tables, from marriages and closing to 66 and the match to 11." />;
}
