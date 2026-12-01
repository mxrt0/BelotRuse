using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class AppearanceTests
{
    private RoomManager _rooms = null!;
    private string _code = null!;

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions());
        _code = _rooms.CreateRoom("host", "Host").Code;
        _rooms.JoinRoom("guest", _code, "Guest");
    }

    private RoomPlayerInfo Player(string name) => _rooms.GetSnapshot(_code).Players.Single(player => player.DisplayName == name);

    [Test]
    public void PlayersStartWithASeatDefaultAndBotsWithTheRobot()
    {
        _rooms.FillWithBots("host");
        var players = _rooms.GetSnapshot(_code).Players;
        Assert.That(Player("Host").Avatar, Is.EqualTo("fox"));
        Assert.That(Player("Host").Color, Is.EqualTo("gold"));
        Assert.That(players.Where(player => !player.IsBot).Select(player => player.Avatar), Is.Unique);
        Assert.That(players.Where(player => player.IsBot).Select(player => player.Avatar), Is.All.EqualTo("robot"));
        Assert.That(players.Select(player => player.Color), Is.All.Not.Empty);
    }

    [Test]
    public void PlayersCanOnlyChooseTheirOwnLookFromTheFixedLists()
    {
        var room = _rooms.SetAppearance("guest", "octopus", "violet");
        Assert.That(room.Players.Single(player => player.DisplayName == "Guest").Avatar, Is.EqualTo("octopus"));
        Assert.That(Player("Guest").Color, Is.EqualTo("violet"));
        Assert.That(Player("Host").Avatar, Is.EqualTo("fox"));

        Assert.Throws<InvalidOperationException>(() => _rooms.SetAppearance("guest", "robot", "violet"));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetAppearance("guest", "dragon", "violet"));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetAppearance("guest", "octopus", "#ff0000"));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetAppearance("guest", null!, null!));
        Assert.Throws<InvalidOperationException>(() => _rooms.SetAppearance("stranger", "fox", "gold"));
    }

    [Test]
    public void TheLookFollowsThePlayerThroughSwapsGamesAndReconnects()
    {
        _rooms.SetAppearance("guest", "unicorn", "coral");
        var before = Player("Guest").Seat;
        _rooms.ChooseSeat("guest", "East");
        Assert.That(Player("Guest").Seat, Is.Not.EqualTo(before));
        Assert.That(Player("Guest").Avatar, Is.EqualTo("unicorn"));

        _rooms.FillWithBots("host");
        _rooms.StartGame("host");
        _rooms.SetAppearance("guest", "penguin", "teal");
        Assert.That(Player("Guest").Avatar, Is.EqualTo("penguin"));

        var token = _rooms.GetReconnectToken("guest");
        _rooms.Disconnect("guest");
        _rooms.Reconnect("guest-again", _code, token);
        Assert.That(Player("Guest").Avatar, Is.EqualTo("penguin"));
        Assert.That(Player("Guest").Color, Is.EqualTo("teal"));
    }

    [Test]
    public void ANewcomerTakingABotSeatPicksTheirOwnLook()
    {
        _rooms.FillWithBots("host");
        _rooms.StartGame("host");
        _rooms.JoinRoom("newcomer", _code, "Newcomer");
        Assert.That(Player("Newcomer").Avatar, Is.Not.EqualTo("robot"));
        _rooms.SetAppearance("newcomer", "lion", "slate");
        Assert.That(Player("Newcomer").Avatar, Is.EqualTo("lion"));
    }
}
