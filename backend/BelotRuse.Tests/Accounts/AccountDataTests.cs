using System.Security.Claims;
using System.Text.Json;
using BelotRuse.Api.Accounts;
using Microsoft.AspNetCore.Http.HttpResults;
using NUnit.Framework;

namespace BelotRuse.Tests.Accounts;

public sealed class AccountDataTests
{
    private static readonly Guid Me = Guid.NewGuid();
    private static readonly Guid Friend = Guid.NewGuid();
    private static ClaimsPrincipal SignedIn(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));
    private static readonly ClaimsPrincipal Anonymous = new(new ClaimsIdentity());

    private static async Task<(InMemoryProfileStore Profiles, InMemoryMatchStore Matches)> Stores()
    {
        var profiles = new InMemoryProfileStore();
        await profiles.Save(Me, new Profile("Мартин", new ProfileSettings { Sound = false }), default);
        await profiles.SavePhoto(Me, [1, 2, 3], "image/png", default);
        var matches = new InMemoryMatchStore();
        await matches.Save(new MatchRecord(MatchRecord.Belote, false, [
            new MatchSeat(0, Me, "Мартин", false, 0, 1), new MatchSeat(1, Friend, "Иво", false, 1, 2),
            new MatchSeat(2, null, "Гост", false, 0, 1), new MatchSeat(3, null, "Ана", false, 1, 2)], [151, 80]), default);
        return (profiles, matches);
    }

    [Test]
    public async Task TheExportHoldsTheProfileAndEveryGame()
    {
        var (profiles, matches) = await Stores();
        var result = (FileContentHttpResult)(await AccountEndpoints.Export(SignedIn(Me), profiles, matches, TimeProvider.System, default)).Result;
        var export = JsonSerializer.Deserialize<AccountExport>(result.FileContents.Span, JsonSerializerOptions.Web)!;
        Assert.Multiple(() =>
        {
            Assert.That(result.FileDownloadName, Is.EqualTo("belotruse-data.json"));
            Assert.That(export.UserId, Is.EqualTo(Me));
            Assert.That(export.DisplayName, Is.EqualTo("Мартин"));
            Assert.That(export.Settings.Sound, Is.False);
            Assert.That(export.HasPhoto, Is.True);
            Assert.That(export.Belote, Is.EqualTo(new MatchStats(1, 1)));
            Assert.That(export.Matches.Single().Players.Single(player => player.IsYou).Name, Is.EqualTo("Мартин"));
        });
    }

    [Test]
    public async Task DeletingAnAccountRemovesItsDataButKeepsOpponentsHistory()
    {
        var (profiles, matches) = await Stores();
        Assert.That(await AccountEndpoints.DeleteAccount(SignedIn(Me), profiles, matches, default), Is.Not.Null);

        var friendStats = await matches.Stats(Friend, 10, default);
        Assert.Multiple(async () =>
        {
            Assert.That(profiles.Has(Me), Is.False);
            Assert.That(await profiles.GetPhoto(Me, default), Is.Null);
            Assert.That((await matches.Stats(Me, 10, default)).Recent, Is.Empty);
            Assert.That(friendStats.Belote, Is.EqualTo(new MatchStats(1, 0)));
            Assert.That(friendStats.Recent.Single().Players.Select(player => player.Name), Does.Contain("Мартин"));
            Assert.That(matches.Saved.Single().Seats.Any(seat => seat.UserId == Me), Is.False);
        });
    }

    [Test]
    public async Task BothNeedASignedInPlayer()
    {
        var (profiles, matches) = await Stores();
        Assert.Multiple(async () =>
        {
            Assert.That((await AccountEndpoints.Export(Anonymous, profiles, matches, TimeProvider.System, default)).Result, Is.TypeOf<UnauthorizedHttpResult>());
            Assert.That((await AccountEndpoints.DeleteAccount(Anonymous, profiles, matches, default)).Result, Is.TypeOf<UnauthorizedHttpResult>());
            Assert.That(profiles.Has(Me), Is.True);
        });
    }
}
