using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring.Interfaces;
using BelotRuse.Game.Tricks;

namespace BelotRuse.Game.Scoring;

public sealed class RuseScoringRules : IScoringRules
{
    private readonly RuseScoringOptions _options;

    public RuseScoringRules(RuseScoringOptions? options = null)
    {
        _options = options ?? new RuseScoringOptions();

        if (_options.RawPointsPerMatchPoint <= 0 ||
            _options.WinningScore <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(options),
                "The scoring divisor and winning score must be positive.");
        }

        var values = new[]
        {
            _options.LastTrickBonus,
            _options.CapotBonus,
            _options.NoTrumpCapotBonus,
            _options.FourAcesNoTrumpBonus,
            _options.FailedContractKertik,
            _options.FailedNoTrumpKertik,
            _options.CapotKertik,
            _options.NoTrumpCapotKertik
        };

        if (values.Any(value => value < 0))
        {
            throw new ArgumentOutOfRangeException(
                nameof(options),
                "Scoring values cannot be negative.");
        }
    }

    public DealScore Calculate(
        GameState state,
        IReadOnlyCollection<ScoreBonus>? bonuses = null)
    {
        ArgumentNullException.ThrowIfNull(state);

        bonuses ??= Array.Empty<ScoreBonus>();

        if (state.Phase != GamePhase.Scoring)
        {
            throw new InvalidOperationException(
                "The deal must be complete before scoring.");
        }

        if (state.CompletedTricks.Count != 8 ||
            state.CurrentTrick is not null ||
            state.CompletedTricks.Any(trick => !trick.IsComplete))
        {
            throw new InvalidOperationException(
                "Scoring requires exactly eight completed tricks.");
        }

        var contract = state.Contract
            ?? throw new InvalidOperationException(
                "No contract was selected.");

        var contractOwner = state.ContractOwnerSeat
            ?? throw new InvalidOperationException(
                "The contract has no owner.");

        var multiplier = state.ContractMultiplier;

        if (multiplier < 1)
        {
            throw new InvalidOperationException(
                "The contract multiplier must be positive.");
        }

        if (contract == ContractType.NoTrump && bonuses.Count > 0)
        {
            throw new InvalidOperationException(
                "Standard announcements are not allowed in No Trump " +
                "under these rules. Four aces are handled separately.");
        }

        ValidateBonuses(state, bonuses);

        var plays = state.CompletedTricks
            .SelectMany(trick => trick.Plays)
            .ToArray();

        if (plays.Length != 32 ||
            plays.Select(play => play.Card).Distinct().Count() != 32)
        {
            throw new InvalidOperationException(
                "Scoring requires all 32 distinct cards.");
        }

        var northSouthRaw = 0;
        var westEastRaw = 0;
        var northSouthTricks = 0;
        var westEastTricks = 0;

        var trickWinners = new List<PlayerSeat>(8);

        // 1. Count trick wins and card points.
        foreach (var trick in state.CompletedTricks)
        {
            var winner = GetTrickWinner(trick, contract);
            trickWinners.Add(winner);

            if (winner.GetTeam() == TeamId.NorthSouth)
            {
                northSouthTricks++;
            }
            else
            {
                westEastTricks++;
            }

            foreach (var play in trick.Plays)
            {
                var points = CardPointValues.GetPoints(
                    play.Card,
                    contract);

                AddTeamPoints(
                    ref northSouthRaw,
                    ref westEastRaw,
                    winner.GetTeam(),
                    points);
            }
        }

        var northSouthCardPoints = northSouthRaw;
        var westEastCardPoints = westEastRaw;

        // 2. Last trick: +10.
        AddTeamPoints(
            ref northSouthRaw,
            ref westEastRaw,
            trickWinners[^1].GetTeam(),
            _options.LastTrickBonus);

        // 3. No Trump: double card points and last-trick points.
        // Capot and announcement bonuses are added afterwards.
        if (contract == ContractType.NoTrump)
        {
            northSouthRaw = checked(northSouthRaw * 2);
            westEastRaw = checked(westEastRaw * 2);
        }

        // 4. Add future announcements / belote bonuses.
        foreach (var bonus in bonuses)
        {
            AddTeamPoints(
                ref northSouthRaw,
                ref westEastRaw,
                bonus.AwardedToSeat.GetTeam(),
                bonus.Points);
        }

        // 5. Ruse exception: four aces in No Trump = 400.
        // This is added after the ordinary No Trump doubling.
        if (contract == ContractType.NoTrump)
        {
            var fourAcesHolder = FindFourAcesHolder(plays);

            if (fourAcesHolder is { } holder)
            {
                AddTeamPoints(
                    ref northSouthRaw,
                    ref westEastRaw,
                    holder.GetTeam(),
                    _options.FourAcesNoTrumpBonus);
            }
        }

        // 6. Capot detection and bonus.
        TeamId? capotLoser = null;

        var isCapot =
            northSouthTricks == 8 ||
            westEastTricks == 8;

        if (isCapot)
        {
            var capotWinner = northSouthTricks == 8
                ? TeamId.NorthSouth
                : TeamId.WestEast;

            capotLoser = GetOpposingTeam(capotWinner);

            var capotBonus = contract == ContractType.NoTrump
                ? _options.NoTrumpCapotBonus
                : _options.CapotBonus;

            AddTeamPoints(
                ref northSouthRaw,
                ref westEastRaw,
                capotWinner,
                capotBonus);
        }

        // 7. Allocate the deal's points.
        var score = AllocatePoints(
            contract,
            contractOwner,
            multiplier,
            northSouthRaw,
            westEastRaw,
            capotLoser);

        TeamScoreBreakdown Breakdown(TeamId team, int cards)
        {
            var factor = contract == ContractType.NoTrump ? 2 : 1;
            var lastTrick = trickWinners[^1].GetTeam() == team
                ? _options.LastTrickBonus * factor : 0;
            var belotes = bonuses.Where(b => b.AwardedToSeat.GetTeam() == team &&
                b.IsBelote).Sum(b => b.Points);
            var announcements = bonuses.Where(b => b.AwardedToSeat.GetTeam() == team &&
                !b.IsBelote).Sum(b => b.Points);
            var capot = isCapot && capotLoser != team
                ? (contract == ContractType.NoTrump ? _options.NoTrumpCapotBonus : _options.CapotBonus)
                : 0;
            var fourAces = contract == ContractType.NoTrump &&
                FindFourAcesHolder(plays)?.GetTeam() == team ? _options.FourAcesNoTrumpBonus : 0;
            return new TeamScoreBreakdown(cards * factor, lastTrick, belotes, announcements,
                capot, fourAces);
        }

        return score with
        {
            NorthSouthBreakdown = Breakdown(TeamId.NorthSouth, northSouthCardPoints),
            WestEastBreakdown = Breakdown(TeamId.WestEast, westEastCardPoints)
        };
    }

    internal DealScore AllocatePoints(
        ContractType contract,
        PlayerSeat contractOwnerSeat,
        int contractMultiplier,
        int northSouthRawPoints,
        int westEastRawPoints,
        TeamId? capotLoserTeam)
    {
        if (contractMultiplier < 1 ||
            northSouthRawPoints < 0 ||
            westEastRawPoints < 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(contractMultiplier),
                "The multiplier must be positive and raw scores non-negative.");
        }

        var contractTeam = contractOwnerSeat.GetTeam();

        var contractPoints = GetPointsForTeam(
            contractTeam,
            northSouthRawPoints,
            westEastRawPoints);

        var opposingTeam = GetOpposingTeam(contractTeam);

        var opposingPoints = GetPointsForTeam(
            opposingTeam,
            northSouthRawPoints,
            westEastRawPoints);

        var outcome = capotLoserTeam switch
        {
            null => contractPoints.CompareTo(opposingPoints) switch
            {
                > 0 => ContractOutcome.Made,
                < 0 => ContractOutcome.Failed,
                _ => ContractOutcome.Hanging
            },
            var loser when loser == contractTeam => ContractOutcome.Failed,
            _ => ContractOutcome.Made
        };

        TeamId? winningTeam = outcome switch
        {
            ContractOutcome.Made => contractTeam,
            ContractOutcome.Failed => opposingTeam,
            _ => null
        };

        var northSouthDelta = 0;
        var westEastDelta = 0;
        var northSouthKertik = 0;
        var westEastKertik = 0;
        var hangingPoints = 0;

        var isCapot = capotLoserTeam.HasValue;

        var totalRawPoints = checked(
            northSouthRawPoints + westEastRawPoints);

        // Hanging deals.
        if (outcome == ContractOutcome.Hanging)
        {
            if (contractMultiplier == 1)
            {
                // With no contra, the defending team records its share.
                // The caller's share hangs until the next decisive deal.
                //
                // Round the whole pool first, then split it. This handles
                // tied scores such as 106-106 correctly: 10 is recorded,
                // 11 hangs.
                var roundedPool = ToMatchPoints(totalRawPoints);
                var defendingShare = roundedPool / 2;
                hangingPoints = roundedPool - defendingShare;

                AddTeamPoints(
                    ref northSouthDelta,
                    ref westEastDelta,
                    opposingTeam,
                    defendingShare);
            }
            else
            {
                // With contra/recontra, all points multiplied by 2/4 hang.
                hangingPoints = ToMatchPoints(
                    checked(totalRawPoints * contractMultiplier));
            }
        }
        else if (contractMultiplier == 1 && outcome == ContractOutcome.Made && capotLoserTeam.HasValue)
        {
            // A capped team scores no positive points, even if it declared a combination.
            AddTeamPoints(ref northSouthDelta, ref westEastDelta, contractTeam, ToMatchPoints(contractPoints));
        }
        else if (contractMultiplier == 1 &&
                 outcome == ContractOutcome.Made)
        {
            // Normal successful contract: each team records its own points.
            var split = RoundTeamPoints(
                contract,
                northSouthRawPoints,
                westEastRawPoints);

            northSouthDelta = split.NorthSouth;
            westEastDelta = split.WestEast;
        }
        else
        {
            // Failed normal contract, or any decisive contra/recontra deal:
            // the team with more points receives the whole deal score.
            var multipliedTotal = checked(
                totalRawPoints * contractMultiplier);

            var wholeDealPoints = ToMatchPoints(multipliedTotal);

            AddTeamPoints(
                ref northSouthDelta,
                ref westEastDelta,
                winningTeam!.Value,
                wholeDealPoints);
        }

        // Contra and recontra make both teams liable for the contract kertik.
        TeamId? kertikTeam = outcome switch
        {
            ContractOutcome.Failed => contractTeam,
            ContractOutcome.Made when contractMultiplier > 1 => opposingTeam,
            _ => null
        };
        if (kertikTeam is { } penalizedTeam)
        {
            var baseKertik = contract == ContractType.NoTrump
                ? _options.FailedNoTrumpKertik
                : _options.FailedContractKertik;

            var penalty = checked(baseKertik * contractMultiplier);

            ApplyKertik(
                penalizedTeam,
                penalty,
                ref northSouthDelta,
                ref westEastDelta,
                ref northSouthKertik,
                ref westEastKertik);
        }

        // Separate Ruse capot penalty, if the deal ended with a capot.
        if (capotLoserTeam is { } capotLoser)
        {
            var baseCapotKertik = contract == ContractType.NoTrump
                ? _options.NoTrumpCapotKertik
                : _options.CapotKertik;

            var penalty = checked(
                baseCapotKertik * contractMultiplier);

            ApplyKertik(
                capotLoser,
                penalty,
                ref northSouthDelta,
                ref westEastDelta,
                ref northSouthKertik,
                ref westEastKertik);
        }

        return new DealScore(
            Outcome: outcome,
            ContractTeam: contractTeam,
            WinningTeam: winningTeam,
            IsCapot: isCapot,
            ContractMultiplier: contractMultiplier,
            NorthSouthRawPoints: northSouthRawPoints,
            WestEastRawPoints: westEastRawPoints,
            NorthSouthDelta: northSouthDelta,
            WestEastDelta: westEastDelta,
            NorthSouthKertikPenalty: northSouthKertik,
            WestEastKertikPenalty: westEastKertik,
            HangingPointsAdded: hangingPoints);
    }

    private (int NorthSouth, int WestEast) RoundTeamPoints(
        ContractType contract,
        int northSouthRaw,
        int westEastRaw)
    {
        var northSouth = ToMatchPoints(northSouthRaw);
        var westEast = ToMatchPoints(westEastRaw);

        // Belot.BG's All Trump rounding exception:
        // when both raw totals end in 4, the lower total rounds up.
        if (contract == ContractType.AllTrump &&
            northSouthRaw % 10 == 4 &&
            westEastRaw % 10 == 4 &&
            northSouthRaw != westEastRaw)
        {
            if (northSouthRaw < westEastRaw)
            {
                northSouth = northSouthRaw / 10 + 1;
                westEast = westEastRaw / 10;
            }
            else
            {
                westEast = westEastRaw / 10 + 1;
                northSouth = northSouthRaw / 10;
            }
        }

        // Suit contracts: when both totals end in 5 or more, rounding each up would give one point too many
        // (65 : 97 → 7 : 10 = 17 instead of 16). Only the team with the higher last digit rounds up;
        // with equal last digits the lower total does.
        var northSouthDigit = northSouthRaw % 10;
        var westEastDigit = westEastRaw % 10;
        if (contract is not (ContractType.AllTrump or ContractType.NoTrump) &&
            _options.RawPointsPerMatchPoint == 10 &&
            northSouthDigit >= 5 && westEastDigit >= 5)
        {
            var northSouthUp = northSouthDigit != westEastDigit
                ? northSouthDigit > westEastDigit
                : northSouthRaw < westEastRaw;
            northSouth = northSouthRaw / 10 + (northSouthUp ? 1 : 0);
            westEast = westEastRaw / 10 + (northSouthUp ? 0 : 1);
        }

        return (northSouth, westEast);
    }

    private int ToMatchPoints(int rawPoints)
    {
        return (int)Math.Round(
            rawPoints / (decimal)_options.RawPointsPerMatchPoint,
            MidpointRounding.AwayFromZero);
    }

    private static PlayerSeat GetTrickWinner(
        Trick trick,
        ContractType contract)
    {
        var winningPlay = trick.Plays[0];
        var leadSuit = winningPlay.Card.Suit;

        for (var i = 1; i < trick.Plays.Count; i++)
        {
            var candidate = trick.Plays[i];

            if (CardRules.Beats(
                    candidate.Card,
                    winningPlay.Card,
                    leadSuit,
                    contract))
            {
                winningPlay = candidate;
            }
        }

        return winningPlay.Seat;
    }

    internal static PlayerSeat? FindFourAcesHolder(
        IEnumerable<PlayedCard> plays)
    {
        foreach (var group in plays
                     .Where(play => play.Card.Rank == Rank.Ace)
                     .GroupBy(play => play.Seat))
        {
            if (group.Select(play => play.Card.Suit).Distinct().Count() == 4)
            {
                return group.Key;
            }
        }

        return null;
    }

    private static void ValidateBonuses(
        GameState state,
        IReadOnlyCollection<ScoreBonus> bonuses)
    {
        foreach (var bonus in bonuses)
        {
            if (string.IsNullOrWhiteSpace(bonus.Code))
            {
                throw new ArgumentException(
                    "Every bonus needs a code.",
                    nameof(bonuses));
            }

            if (bonus.Points < 0)
            {
                throw new ArgumentOutOfRangeException(
                    nameof(bonuses),
                    "Bonus points cannot be negative.");
            }

            if (!state.Players.Any(
                    player => player.Seat == bonus.AwardedToSeat))
            {
                throw new ArgumentException(
                    $"No player occupies seat {bonus.AwardedToSeat}.",
                    nameof(bonuses));
            }
        }
    }

    private static void ApplyKertik(
        TeamId team,
        int penalty,
        ref int northSouthDelta,
        ref int westEastDelta,
        ref int northSouthKertik,
        ref int westEastKertik)
    {
        AddTeamPoints(
            ref northSouthDelta,
            ref westEastDelta,
            team,
            -penalty);

        if (team == TeamId.NorthSouth)
        {
            northSouthKertik = checked(northSouthKertik + penalty);
        }
        else
        {
            westEastKertik = checked(westEastKertik + penalty);
        }
    }

    private static int GetPointsForTeam(
        TeamId team,
        int northSouth,
        int westEast)
    {
        return team switch
        {
            TeamId.NorthSouth => northSouth,
            TeamId.WestEast => westEast,
            _ => throw new ArgumentOutOfRangeException(nameof(team))
        };
    }

    private static TeamId GetOpposingTeam(TeamId team)
    {
        return team switch
        {
            TeamId.NorthSouth => TeamId.WestEast,
            TeamId.WestEast => TeamId.NorthSouth,
            _ => throw new ArgumentOutOfRangeException(nameof(team))
        };
    }

    private static void AddTeamPoints(
        ref int northSouth,
        ref int westEast,
        TeamId team,
        int points)
    {
        if (team == TeamId.NorthSouth)
        {
            northSouth = checked(northSouth + points);
        }
        else
        {
            westEast = checked(westEast + points);
        }
    }
}
