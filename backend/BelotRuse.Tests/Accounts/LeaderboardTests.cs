using System.Security.Claims;
using BelotRuse.Api.Accounts;
using Microsoft.AspNetCore.Http.HttpResults;
using NUnit.Framework;

namespace BelotRuse.Tests.Accounts;

public sealed class LeaderboardTests
{
    private static LeaderboardPlayer Player(string name, int played, int wins, Guid? id = null) =>
        new(id ?? Guid.NewGuid(), name, null, null, null, played, wins);

    [Test]
    public void RanksByWinRateThenWinsAndSkipsNewcomers()
    {
        var ranked = LeaderboardRules.Rank([
            Player("Few", 4, 4), Player("Half", 10, 5), Player("Best", 5, 4), Player("Many", 20, 10), Player("Ties", 10, 5)]);
        Assert.That(ranked.Select(player => player.Name), Is.EqualTo(new[] { "Best", "Many", "Half", "Ties" }));

        var view = LeaderboardRules.View(ranked, ranked[2].UserId);
        Assert.That(view.Select(entry => entry.Rank), Is.EqualTo(new[] { 1, 2, 3, 3 }));
        Assert.That(view.Single(entry => entry.IsYou).Name, Is.EqualTo("Half"));
    }

    [Test]
    public async Task CountsOnlyBotFreeGamesOfTheChosenGameAndMarksTheViewer()
    {
        var me = Guid.NewGuid();
        var rival = Guid.NewGuid();
        var store = new InMemoryMatchStore();
        for (var game = 0; game < 6; game++)
        {
            await store.Save(new MatchRecord(MatchRecord.Belote, false,
                [new MatchSeat(0, me, "Аз", false, 0, game < 4 ? 1 : 2), new MatchSeat(1, rival, "Той", false, 1, game < 4 ? 2 : 1)]), CancellationToken.None);
            await store.Save(new MatchRecord(MatchRecord.Belote, true,
                [new MatchSeat(0, rival, "Той", false, 0, 1), new MatchSeat(1, null, "Бот", true, 1, 2)]), CancellationToken.None);
        }
        await store.Save(new MatchRecord(MatchRecord.Poker, false, [new MatchSeat(0, me, "Аз", false, null, 1)]), CancellationToken.None);

        var board = new Leaderboard(store, TimeProvider.System);
        var user = new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", me.ToString())], "test"));
        var belote = ((Ok<IReadOnlyList<LeaderboardEntry>>)(await AccountEndpoints.Leaderboard("belote", user, board, CancellationToken.None)).Result).Value!;
        Assert.Multiple(() =>
        {
            Assert.That(belote.Select(entry => (entry.Name, entry.Played, entry.Wins, entry.IsYou)),
                Is.EqualTo(new[] { ("Аз", 6, 4, true), ("Той", 6, 2, false) }));
        });

        var poker = ((Ok<IReadOnlyList<LeaderboardEntry>>)(await AccountEndpoints.Leaderboard("poker", user, board, CancellationToken.None)).Result).Value!;
        Assert.That(poker, Is.Empty, "One game is below the minimum.");
        Assert.That((await AccountEndpoints.Leaderboard("chess", user, board, CancellationToken.None)).Result, Is.TypeOf<BadRequest<string>>());
        var off = (Ok<IReadOnlyList<LeaderboardEntry>>)(await AccountEndpoints.Leaderboard("belote", new ClaimsPrincipal(), null, CancellationToken.None)).Result;
        Assert.That(off.Value, Is.Empty);
    }

    [Test]
    public async Task SantaseRanksByRatingAndShowsInTheProfileStats()
    {
        Guid me = Guid.NewGuid(), rival = Guid.NewGuid();
        var store = new InMemoryMatchStore();
        for (var game = 0; game < 5; game++)
            await store.Save(new MatchRecord(MatchRecord.Santase, false,
                [new MatchSeat(0, me, "Аз", false, null, game < 3 ? 1 : 2), new MatchSeat(1, rival, "Той", false, null, game < 3 ? 2 : 1)],
                [11, 7]), CancellationToken.None);

        var board = new Leaderboard(store, TimeProvider.System);
        var santase = ((Ok<IReadOnlyList<LeaderboardEntry>>)(await AccountEndpoints.Leaderboard("santase", new ClaimsPrincipal(), board, CancellationToken.None)).Result).Value!;
        Assert.That(santase.Select(entry => entry.Name), Is.EqualTo(new[] { "Аз", "Той" }));
        Assert.That(santase[0].Rating, Is.GreaterThan(RatingRules.Start));

        var stats = await store.Stats(me, 10, CancellationToken.None);
        Assert.Multiple(() =>
        {
            Assert.That(stats.Santase, Is.EqualTo(new MatchStats(5, 3)));
            Assert.That(stats.SantaseRating!.Games, Is.EqualTo(5));
            Assert.That(stats.BeloteRating, Is.Null);
            Assert.That(stats.Recent[0].Game, Is.EqualTo(MatchRecord.Santase));
        });
    }
}
