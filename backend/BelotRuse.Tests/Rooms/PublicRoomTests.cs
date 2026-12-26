using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class PublicRoomTests
{
    private RoomManager _rooms = null!;

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions());
    }

    [Test]
    public void NewRoomsArePrivateAndNeverListed()
    {
        var room = _rooms.CreateRoom("host", "Host");
        Assert.Multiple(() =>
        {
            Assert.That(room.IsPublic, Is.False);
            Assert.That(room.RoomName, Is.Null);
            Assert.That(_rooms.ListPublicRooms(), Is.Empty);
        });
    }

    [Test]
    public void TheHostCanListAndUnlistTheRoom()
    {
        var code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.JoinRoom("guest", code, "Guest");
        _rooms.SetBot("host", "South", enabled: true);

        var listed = _rooms.SetListing("host", true, "  Петъчна   игра ");
        Assert.That(listed.IsPublic, Is.True);
        Assert.That(listed.RoomName, Is.EqualTo("Петъчна игра"));
        var card = _rooms.ListPublicRooms().Single();
        Assert.That(card.Players.Select(player => (player.Name, player.IsHost, player.IsBot)).Take(2),
            Is.EqualTo(new[] { ("Host", true, false), ("Guest", false, false) }));
        Assert.That(card.Players[0].Avatar, Is.Not.Null);
        Assert.That(card.Players[2], Has.Property("IsBot").True.And.Property("Photo").Null);
        Assert.That(card with { Players = [] }, Is.EqualTo(
            new PublicRoomView(code, "Петъчна игра", "Host", Humans: 2, Bots: 1, MaxPlayers: 4, InGame: false, Joinable: true) { RuleSet = "ruse" }));

        _rooms.SetListing("host", false, "Петъчна игра");
        Assert.That(_rooms.ListPublicRooms(), Is.Empty);
        Assert.That(_rooms.GetSnapshot(code).RoomName, Is.EqualTo("Петъчна игра"));
    }

    [Test]
    public void OnlyTheHostCanChangeTheListing()
    {
        var code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.JoinRoom("guest", code, "Guest");
        Assert.Throws<InvalidOperationException>(() => _rooms.SetListing("guest", true, null));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetListing("stranger", true, null));
        Assert.That(_rooms.ListPublicRooms(), Is.Empty);
    }

    [Test]
    public void RoomNamesAreCleanedAndLimited()
    {
        _rooms.CreateRoom("host", "Host");
        Assert.That(_rooms.SetListing("host", true, "   ").RoomName, Is.Null);
        Assert.That(_rooms.SetListing("host", true, "Ma‮ss\u0007a").RoomName, Is.EqualTo("Massa"));
        Assert.That(_rooms.SetListing("host", true, new string('x', 30)).RoomName, Has.Length.EqualTo(30));
        Assert.Throws<ArgumentException>(() => _rooms.SetListing("host", true, new string('x', 31)));
    }

    [Test]
    public void FullRoomsAreListedButNotJoinable()
    {
        var code = _rooms.CreateRoom("host", "Host").Code;
        foreach (var guest in new[] { "a", "b", "c" }) _rooms.JoinRoom(guest, code, $"Player {guest}");
        _rooms.SetListing("host", true, null);
        var room = _rooms.ListPublicRooms().Single();
        Assert.That(room.Humans, Is.EqualTo(4));
        Assert.That(room.Joinable, Is.False);
    }

    [Test]
    public void GamesInProgressAreJoinableOnlyThroughABotSeat()
    {
        var code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.FillWithBots("host");
        _rooms.SetListing("host", true, null);
        _rooms.StartGame("host");

        var room = _rooms.ListPublicRooms().Single();
        Assert.That(room.InGame, Is.True);
        Assert.That(room.Joinable, Is.True);

        foreach (var guest in new[] { "a", "b", "c" }) _rooms.JoinRoom(guest, code, $"Player {guest}");
        room = _rooms.ListPublicRooms().Single();
        Assert.That(room.Bots, Is.Zero);
        Assert.That(room.Joinable, Is.False);
    }

    [Test]
    public void RoomsWithNoConnectedPlayerAreHiddenAndClosedRoomsForgotten()
    {
        var code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.JoinRoom("guest", code, "Guest");
        _rooms.SetListing("host", true, null);
        _rooms.Disconnect("host");
        Assert.That(_rooms.ListPublicRooms(), Has.Count.EqualTo(1));
        _rooms.Disconnect("guest");
        Assert.That(_rooms.ListPublicRooms(), Is.Empty);

        var other = _rooms.CreateRoom("solo", "Solo").Code;
        _rooms.SetListing("solo", true, null);
        _rooms.LeaveRoom("solo");
        Assert.That(_rooms.ListPublicRooms().Select(room => room.Code), Does.Not.Contain(other));
    }

    [Test]
    public void BusierJoinableRoomsAreListedFirst()
    {
        var quiet = _rooms.CreateRoom("one", "One").Code;
        _rooms.SetListing("one", true, null);
        var busy = _rooms.CreateRoom("two", "Two").Code;
        _rooms.JoinRoom("three", busy, "Three");
        _rooms.SetListing("two", true, null);
        var full = _rooms.CreateRoom("four", "Four").Code;
        foreach (var guest in new[] { "a", "b", "c" }) _rooms.JoinRoom(guest, full, $"Player {guest}");
        _rooms.SetListing("four", true, null);

        Assert.That(_rooms.ListPublicRooms().Select(room => room.Code), Is.EqualTo(new[] { busy, quiet, full }));
    }
}
