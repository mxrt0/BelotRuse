# Сантасе (66): rules the engine implements

Signed off: the common Bulgarian rules, played to 11 game points. `BelotRuse.Game/Santase/` implements this page; `BelotRuse.Tests/Santase/` has a test for every rule.

## Cards and dealing

| | |
|---|---|
| Deck | 24 cards: 9, J, Q, K, 10, A in four suits |
| Card points | A 11 · 10 10 · K 4 · Q 3 · J 2 · 9 0 (120 in the deck) |
| Trick order | A > 10 > K > Q > J > 9; a trump beats any non-trump |
| Deal | 3 cards each, starting with the non-dealer; the next card is turned face up as trump; then 3 more each |
| Talon | 11 face-down cards with the face-up trump under them (12 in all) |
| First lead | The non-dealer |
| Next dealer | The loser of the deal; the first dealer of a match is random |

## Open phase (talon open)

- Any card may be played; there is no duty to follow suit or to trump.
- The trick winner draws first, then the other player. The last card drawn is the face-up trump, so it goes to the loser of that trick.
- The trick winner leads next.

## Marriages (20 / 40)

- A king and queen of the same suit, held together.
- Only the player on lead announces one, and then leads its king or queen. They may instead declare 66 at once if the marriage takes them there.
- 40 in trumps, 20 otherwise.
- The points count only once the announcer has won a trick; until then they wait.
- Marriages may be announced at any point of the deal, also after closing and with the talon empty.

## Exchanging the trump nine

- The player on lead may swap the 9 of trumps for the face-up trump.
- Only while the talon is open and holds more than 2 cards, and only after that player has won a trick.

## Closing the talon

- The player on lead may close the talon before leading, while it is open and holds at least 3 cards (so at least 4: the talon always holds an even number).
- From then on, and once the talon runs out, play is strict:
  - follow suit, and take the trick if you can;
  - if you can't follow suit, play a trump if you have one;
  - otherwise play any card.

## Declaring 66

- The player on lead, before leading, may declare 66 once they have won a trick. Their points are their tricks plus their counted marriages. The deal ends at once.
- A correct declaration scores, by the opponent's points at that moment:

| Opponent | Declarer scores |
|---|---|
| 33 or more | 1 |
| under 33 | 2 |
| no trick taken | 3 |

- A wrong declaration (under 66): the opponent scores 3.
- If the talon was closed, the closer must reach 66:
  - a correct declaration by the closer scores by the table above;
  - a correct declaration by the other player scores 3;
  - if the cards run out and nobody declared, the closer scores by the table if they have 66, otherwise the other player scores 3.
- If the talon ran out without a closing, the last trick is worth +10. If nobody declared by the end, the winner of the last trick takes the deal and scores by the table above.

## Match

- The first player to **11** game points wins the match.

## Table rules (not card rules)

- Leaving a match between two people ends it: the other player wins with the score as it stands. If no deal was finished yet, the winner's result doesn't count, but the leaver's loss does. When the opponent has been offline for a minute, leaving costs nothing: a bot takes the seat and the match doesn't count.
- When the turn timer runs out, the lowest legal card is played. The player never announces, swaps, closes or declares on a timeout.
- Bots see only what a careful player could know: their own hand, the face-up trump, the talon count, every card played and who took it, announced marriages, and the swapped trump.
