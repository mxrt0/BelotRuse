using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Rules;
using BelotRoom.Game.Scoring.Interfaces;
using BelotRoom.Game.Tricks;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Scoring;

public sealed class RuseScoringRules : IScoringRules
{
    private readonly RuseScoringOptions _options;

    public RuseScoringRules(RuseScoringOptions? options = null)
    {
        _options = options ?? new RuseScoringOptions();

        if (_options.RawPointsPerMatchPoint <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(options),
                "RawPointsPerMatchPoint must be positive.");
        }

        if (_options.FailedContractKertik < 0 ||
            _options.FailedNoTrumpKertik < 0 ||
            _options.LastTrickBonus < 0 ||
            _options.CapotBonus < 0 ||
            _options.NoTrumpCapotBonus < 0 ||
            _options.FourAcesNoTrumpBonus < 0)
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
                "A deal can only be scored after all tricks have been played.");
        }

        if (state.CompletedTricks.Count != 8)
        {
            throw new InvalidOperationException(
                "A completed deal must contain exactly eight tricks.");
        }

        if (state.CurrentTrick is not null ||
            state.CompletedTricks.Any(trick => !trick.IsComplete))
        {
            throw new InvalidOperationException(
                "All tricks must be complete before scoring.");
        }

        var contract = state.Contract
            ?? throw new InvalidOperationException(
                "The deal has no selected contract.");

        var contractOwnerSeat = state.ContractOwnerSeat
            ?? throw new InvalidOperationException(
                "The deal has no contract owner.");

        var contractMultiplier = state.ContractMultiplier;

        if (contractMultiplier < 1)
        {
            throw new InvalidOperationException(
                "The contract multiplier must be positive.");
        }

        var playedCards = state.CompletedTricks
            .SelectMany(trick => trick.Plays)
            .ToArray();

        if (playedCards.Length != 32 ||
            playedCards.Distinct().Count() != 32)
        {
            throw new InvalidOperationException(
                "The completed deal must contain all 32 distinct cards.");
        }

        ValidateBonuses(state, contract, bonuses);

        var northSouthRawPoints = 0;
        var westEastRawPoints = 0;

        var northSouthTricks = 0;
        var westEastTricks = 0;

        var trickWinners = new List<PlayerSeat>(8);

        // 1. Find every trick's winner and count that trick's card points.
        foreach (var trick in state.CompletedTricks)
        {
            var winnerSeat = GetTrickWinner(trick, contract);
            var winnerTeam = winnerSeat.GetTeam();

            trickWinners.Add(winnerSeat);

            if (winnerTeam == TeamId.NorthSouth)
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
                    ref northSouthRawPoints,
                    ref westEastRawPoints,
                    play.Seat.GetTeam(),
                    points);
            }
        }

        // 2. Award 10 points for the final trick.
        var lastTrickWinner = trickWinners[^1];

        AddTeamPoints(
            ref northSouthRawPoints,
            ref westEastRawPoints,
            lastTrickWinner.GetTeam(),
            _options.LastTrickBonus);

        // 3. In No Trump, double the card points and last-trick bonus.
        if (contract == ContractType.NoTrump)
        {
            northSouthRawPoints *= 2;
            westEastRawPoints *= 2;
        }

        // 4. Add any already-validated bonuses.
        // In Ruse No Trump, four aces is handled separately below.
        foreach (var bonus in bonuses)
        {
            AddTeamPoints(
                ref northSouthRawPoints,
                ref westEastRawPoints,
                bonus.AwardedToSeat.GetTeam(),
                bonus.Points);
        }

        // 5. Detect capot and add its bonus.
        var isCapot =
            northSouthTricks == 8 ||
            westEastTricks == 8;

        if (isCapot)
        {
            var capotTeam = northSouthTricks == 8
                ? TeamId.NorthSouth
                : TeamId.WestEast;

            var capotBonus = contract == ContractType.NoTrump
                ? _options.NoTrumpCapotBonus
                : _options.CapotBonus;

            AddTeamPoints(
                ref northSouthRawPoints,
                ref westEastRawPoints,
                capotTeam,
                capotBonus);
        }

        // 6. Ruse special rule: four aces in No Trump are worth 400.
        // We can identify their original holder by who played each ace.
        if (contract == ContractType.NoTrump)
        {
            var fourAcesHolder = FindFourAcesHolder(playedCards);

            if (fourAcesHolder is { } holderSeat)
            {
                AddTeamPoints(
                    ref northSouthRawPoints,
                    ref westEastRawPoints,
                    holderSeat.GetTeam(),
                    _options.FourAcesNoTrumpBonus);
            }
        }

        // 7. Apply the contract result, multiplier, and kertik.
        return AllocatePoints(
            contract,
            contractOwnerSeat,
            contractMultiplier,
            northSouthRawPoints,
            westEastRawPoints,
            isCapot);
    }

    private static void ValidateBonuses(
        GameState state,
        ContractType contract,
        IReadOnlyCollection<ScoreBonus> bonuses)
    {
        if (contract == ContractType.NoTrump && bonuses.Count > 0)
        {
            throw new InvalidOperationException(
                "Under the Ruse rules, No Trump allows no standard " +
                "announcements. Four aces are detected automatically.");
        }

        foreach (var bonus in bonuses)
        {
            if (string.IsNullOrWhiteSpace(bonus.Code))
            {
                throw new ArgumentException(
                    "Every bonus must have a code.",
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
        IEnumerable<PlayedCard> playedCards)
    {
        var aceGroups = playedCards
            .Where(play => play.Card.Rank == Rank.Ace)
            .GroupBy(play => play.Seat);

        foreach (var group in aceGroups)
        {
            var distinctAceSuits = group
                .Select(play => play.Card.Suit)
                .Distinct()
                .Count();

            if (distinctAceSuits == 4)
            {
                return group.Key;
            }
        }

        return null;
    }

    internal DealScore AllocatePoints(
        ContractType contract,
        PlayerSeat contractOwnerSeat,
        int contractMultiplier,
        int northSouthRawPoints,
        int westEastRawPoints,
        bool isCapot)
    {
        if (contractMultiplier < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(contractMultiplier));
        }

        if (northSouthRawPoints < 0 || westEastRawPoints < 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(northSouthRawPoints),
                "Raw points cannot be negative.");
        }

        var contractTeam = contractOwnerSeat.GetTeam();

        var contractTeamPoints = GetPointsForTeam(
            contractTeam,
            northSouthRawPoints,
            westEastRawPoints);

        var opposingTeamPoints = GetPointsForTeam(
            GetOpposingTeam(contractTeam),
            northSouthRawPoints,
            westEastRawPoints);

        // The declaring team must finish with strictly more points.
        // A tie therefore counts as a failed contract in this ruleset.
        var contractMade = contractTeamPoints > opposingTeamPoints;

        var northSouthDelta = 0;
        var westEastDelta = 0;
        var kertikPenaltyApplied = 0;

        if (contractMade && contractMultiplier == 1)
        {
            // Ordinary successful contract:
            // both teams record their own points.
            northSouthDelta = ToMatchPoints(northSouthRawPoints);
            westEastDelta = ToMatchPoints(westEastRawPoints);
        }
        else
        {
            // A failed contract awards the whole deal to the opponents.
            // With contra/recontra, the whole deal is multiplied and
            // awarded to whichever team won the contract.
            var pointsReceivingWholeDeal = contractMade
                ? contractTeam
                : GetOpposingTeam(contractTeam);

            var wholeDealRawPoints = checked(
                (northSouthRawPoints + westEastRawPoints)
                * contractMultiplier);

            var wholeDealMatchPoints = ToMatchPoints(
                wholeDealRawPoints);

            AddTeamPoints(
                ref northSouthDelta,
                ref westEastDelta,
                pointsReceivingWholeDeal,
                wholeDealMatchPoints);

            if (!contractMade)
            {
                var baseKertik = contract == ContractType.NoTrump
                    ? _options.FailedNoTrumpKertik
                    : _options.FailedContractKertik;

                kertikPenaltyApplied = checked(
                    baseKertik * contractMultiplier);

                // The declaring team loses the kertik as well.
                AddTeamPoints(
                    ref northSouthDelta,
                    ref westEastDelta,
                    contractTeam,
                    -kertikPenaltyApplied);
            }
        }

        return new DealScore(
            ContractTeam: contractTeam,
            ContractMade: contractMade,
            IsCapot: isCapot,
            ContractMultiplier: contractMultiplier,
            NorthSouthRawPoints: northSouthRawPoints,
            WestEastRawPoints: westEastRawPoints,
            NorthSouthDelta: northSouthDelta,
            WestEastDelta: westEastDelta,
            KertikPenaltyApplied: kertikPenaltyApplied);
    }

    private int ToMatchPoints(int rawPoints)
    {
        return (int)Math.Round(
            rawPoints / (decimal)_options.RawPointsPerMatchPoint,
            MidpointRounding.AwayFromZero);
    }

    private static int GetPointsForTeam(
        TeamId team,
        int northSouthPoints,
        int westEastPoints)
    {
        return team switch
        {
            TeamId.NorthSouth => northSouthPoints,
            TeamId.WestEast => westEastPoints,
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
        ref int northSouthPoints,
        ref int westEastPoints,
        TeamId team,
        int points)
    {
        if (team == TeamId.NorthSouth)
        {
            northSouthPoints = checked(northSouthPoints + points);
        }
        else
        {
            westEastPoints = checked(westEastPoints + points);
        }
    }
}