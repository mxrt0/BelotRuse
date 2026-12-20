using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomDirectoryTests
{
    private RoomManager _belote = null!;
    private PokerRooms _poker = null!;
    private SantaseRooms _santase = null!;

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();
        _belote = new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(options), announcements), announcements, new DropCardsService(), options);
        _poker = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        _santase = new SantaseRooms(TimeProvider.System, new RoomLifecycleOptions(), new ActionTimingOptions());
    }

    [Test]
    public void ACodeFindsItsGameInAnyCase()
    {
        var belote = _belote.CreateRoom("b", "Ана").Code;
        var poker = _poker.Create("p", "Боян").Snapshot.Code;
        var santase = _santase.Create("s", "Вера").Snapshot.Code;

        Assert.Multiple(() =>
        {
            Assert.That(RoomDirectory.GameOf(belote, _belote, _poker, _santase), Is.EqualTo("belote"));
            Assert.That(RoomDirectory.GameOf(poker.ToLowerInvariant(), _belote, _poker, _santase), Is.EqualTo("poker"));
            Assert.That(RoomDirectory.GameOf($" {santase} ", _belote, _poker, _santase), Is.EqualTo("santase"));
        });
    }

    [TestCase("")]
    [TestCase("ABC")]
    [TestCase("ABCDEFG")]
    [TestCase("ABC-12")]
    [TestCase("ZZZZZZ")]
    public void MalformedOrUnknownCodesFindNothing(string code) =>
        Assert.That(RoomDirectory.GameOf(code, _belote, _poker, _santase), Is.Null);

    [Test]
    public void OnlyPublicTablesAreListedForEachGame()
    {
        _belote.CreateRoom("b1", "Ана");
        _belote.SetListing("b1", true, "Вечерен белот");
        _belote.CreateRoom("b2", "Тайна");
        _poker.Create("p", "Боян");
        _poker.SetListing("p", true, null);
        _santase.Create("s", "Вера");

        var view = new PublicTablesView(_belote.ListPublicRooms(), _poker.ListPublic(), _santase.ListPublic());

        Assert.Multiple(() =>
        {
            Assert.That(view.Belote.Select(room => room.Name), Is.EqualTo(new[] { "Вечерен белот" }));
            Assert.That(view.Poker.Select(room => room.HostName), Is.EqualTo(new[] { "Боян" }));
            Assert.That(view.Santase, Is.Empty);
        });
    }
}
