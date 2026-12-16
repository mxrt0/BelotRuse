using BelotRuse.Api.Accounts;
using NUnit.Framework;

namespace BelotRuse.Tests.Accounts;

public sealed class RatingTests
{
    private static MatchRecord Belote(Guid? a, Guid? b, Guid? c, Guid? d, bool northSouthWins = true, bool hasBots = false) =>
        new(MatchRecord.Belote, hasBots, [
            new MatchSeat(0, a, "A", false, 0, northSouthWins ? 1 : 2),
            new MatchSeat(1, b, "B", false, 1, northSouthWins ? 2 : 1),
            new MatchSeat(2, c, "C", false, 0, northSouthWins ? 1 : 2),
            new MatchSeat(3, d, "D", false, 1, northSouthWins ? 2 : 1)]);

    [Test]
    public void EvenTeamsMoveByHalfTheirK()
    {
        Guid a = Guid.NewGuid(), b = Guid.NewGuid();
        var changes = RatingRules.Changes(Belote(a, b, null, null), new Dictionary<Guid, PlayerRating>());
        Assert.That(changes[a], Is.EqualTo(20));
        Assert.That(changes[b], Is.EqualTo(-20));
        Assert.That(changes, Has.Count.EqualTo(2), "guests get no rating");
    }

    [Test]
    public void AnUpsetMovesMoreThanAnExpectedWinAndSettledPlayersMoveLess()
    {
        Guid strong = Guid.NewGuid(), weak = Guid.NewGuid();
        var ratings = new Dictionary<Guid, PlayerRating>
        {
            [strong] = new(1400, 1400, 30),
            [weak] = new(1000, 1000, 3)
        };
        var expected = RatingRules.Changes(Belote(strong, weak, null, null), ratings);
        var upset = RatingRules.Changes(Belote(strong, weak, null, null, northSouthWins: false), ratings);

        // Team strength averages the seats, guests at 1000: 1200 against 1000.
        Assert.That(expected[strong], Is.EqualTo((int)Math.Round(24 * (1 - RatingRules.Expected(1200, 1000)), MidpointRounding.AwayFromZero)));
        Assert.That(upset[weak], Is.GreaterThan(Math.Abs(expected[weak])));
        Assert.That(Math.Abs(upset[strong]), Is.LessThan(upset[weak]), "K is 24 once settled and 40 while new");
    }

    [Test]
    public void SantasePlayersAreTeamsOfOne()
    {
        Guid winner = Guid.NewGuid(), loser = Guid.NewGuid();
        var match = new MatchRecord(MatchRecord.Santase, false,
            [new MatchSeat(0, winner, "A", false, null, 1), new MatchSeat(1, loser, "B", false, null, 2)]);
        var ratings = new Dictionary<Guid, PlayerRating> { [loser] = new(1200, 1200, 20) };
        var changes = RatingRules.Changes(match, ratings);
        Assert.That(changes[winner], Is.EqualTo((int)Math.Round(40 * (1 - RatingRules.Expected(1000, 1200)), MidpointRounding.AwayFromZero)));
        Assert.That(changes[loser], Is.EqualTo(-(int)Math.Round(24 * (1 - RatingRules.Expected(1000, 1200)), MidpointRounding.AwayFromZero)));
        Assert.That(RatingRules.Counts(match with { HasBots = true }), Is.False);
    }

    [Test]
    public void OnlyBotFreeBeloteMatchesCount()
    {
        var me = Guid.NewGuid();
        Assert.That(RatingRules.Counts(Belote(me, null, null, null)), Is.True);
        Assert.That(RatingRules.Counts(Belote(me, null, null, null, hasBots: true)), Is.False);
        Assert.That(RatingRules.Counts(Belote(null, null, null, null)), Is.False);
        // House-rule tables show in history but are not rated.
        Assert.That(RatingRules.Counts(Belote(me, null, null, null) with { RuleSet = "custom" }), Is.False);
        Assert.That(RatingRules.Counts(Belote(me, null, null, null) with { RuleSet = "classic" }), Is.True);
        Assert.That(RatingRules.Counts(new MatchRecord(MatchRecord.Poker, false,
            [new MatchSeat(0, me, "A", false, null, 1), new MatchSeat(1, null, "B", false, null, 2)])), Is.False);
    }

    [Test]
    public void ApplyKeepsThePeakAndCountsGames()
    {
        var first = RatingRules.Apply(null, 20);
        var second = RatingRules.Apply(first, -30);
        Assert.That(first, Is.EqualTo(new PlayerRating(1020, 1020, 1)));
        Assert.That(second, Is.EqualTo(new PlayerRating(990, 1020, 2)));
    }

    [Test]
    public async Task TheStoreRatesMatchesAndShowsChangesInStatsAndTheLeaderboard()
    {
        Guid me = Guid.NewGuid(), rival = Guid.NewGuid();
        var store = new InMemoryMatchStore();
        for (var game = 0; game < 6; game++)
            await store.Save(Belote(me, rival, null, null, northSouthWins: game != 5), CancellationToken.None);
        await store.Save(Belote(me, rival, null, null, hasBots: true), CancellationToken.None);

        var stats = await store.Stats(me, 10, CancellationToken.None);
        Assert.That(stats.BeloteRating!.Games, Is.EqualTo(6));
        Assert.That(stats.BeloteRating.Rating, Is.GreaterThan(1000));
        Assert.That(stats.BeloteRating.Peak, Is.GreaterThan(stats.BeloteRating.Rating), "the last game was a loss");
        Assert.That(stats.Recent[0].RatingChange, Is.Null, "a game with bots isn't rated");
        Assert.That(stats.Recent[1].RatingChange, Is.LessThan(0));
        Assert.That(await store.Rating(rival, MatchRecord.Belote, CancellationToken.None), Is.Not.Null);

        var board = await new Leaderboard(store, TimeProvider.System).Get(MatchRecord.Belote, me, CancellationToken.None);
        Assert.That(board.Select(entry => entry.IsYou), Is.EqualTo(new[] { true, false }));
        Assert.That(board[0].Rating, Is.EqualTo(stats.BeloteRating.Rating));

        await store.Forget(me, CancellationToken.None);
        Assert.That(await store.Rating(me, MatchRecord.Belote, CancellationToken.None), Is.Null);
    }

    [Test]
    public void TheBeloteBoardRanksByRatingAheadOfWinRate()
    {
        LeaderboardPlayer Player(string name, int played, int wins, int rating) => new(Guid.NewGuid(), name, null, null, null, played, wins, rating);
        var ranked = LeaderboardRules.Rank([Player("Lucky", 5, 5, 1080), Player("Strong", 40, 25, 1250)], byRating: true);
        Assert.That(ranked.Select(player => player.Name), Is.EqualTo(new[] { "Strong", "Lucky" }));
    }
}
