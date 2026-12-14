# Classic rules: what changes from Ruse

**Status: signed off by the owner on 2026-12-14.** This table is the source of truth for
`RuleSets.Options(BeloteRuleSet.Classic)` (`backend/BelotRuse.Game/Scoring/RuleSets.cs`),
its tests (`Scoring/ClassicRulesTests.cs`, `Rooms/RuleSetTests.cs`), the frontend copy in
`frontend/src/services/ruleSets.ts` (checked against the C# file by `tests/ruleSets.test.mjs`)
and the rules page section "Класически правила — разлики".

The host picks the rule set in the lobby (`SetRuleSet` on `BelotHub`); it is locked once the
game starts. Quick match always plays Ruse rules. Bots play the same way under both.

| # | Rule | Ruse | Classic |
|---|---|---|---|
| 1 | Card values, last trick +10, No Trump card points ×2 | as in the rules page | same |
| 2 | Bidding order, contra ×2, recontra ×4 | as in the rules page | same |
| 3 | Play rules (follow suit, over-trump, cut) | as in the rules page | same |
| 4 | Announcements (sequences, carré, belote 20) in suit and All Trump | allowed | same |
| 5 | Announcements and belote in No Trump | none, except four aces (row 6) | none |
| 6 | Four aces in No Trump | +400, declared like a carré | not counted, can't be declared |
| 7 | Capot in a suit or All Trump | +90 | +90 |
| 8 | Capot in No Trump | +180 (440 → **44 : 0**) | +90, not doubled (350 → **35 : 0**) |
| 9 | Kertik for a failed contract | −10 (No Trump −20), ×2/×4 with contra/recontra | none |
| 10 | Kertik for the defenders when a contra/recontra contract is made | −10 × multiplier | none |
| 11 | Extra kertik for the team that is capot-ed | −10 (No Trump −20) | none |
| 12 | The capot-ed team scores nothing positive | yes | yes |
| 13 | Made contract: each team records its own points | yes | same |
| 14 | Failed contract: the defenders take the whole deal | yes | same |
| 15 | Hanging (equal points): defenders record their half, the rest hangs; with contra everything hangs | yes | same |
| 16 | Rounding: ÷10, from 5 up; All Trump "both end in 4" exception | yes | same |
| 17 | Match target | 151, must be ahead, no finish on a hanging deal | same |
| 18 | A capot doesn't end the match early | yes | same |
