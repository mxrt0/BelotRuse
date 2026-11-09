using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomBiddingTests
{
    private RoomManager _manager = null!;
    private string _roomCode = null!;

    [SetUp]
    public void SetUp()
    {
        var dealService = new DealService();
        var biddingService = new BiddingService(dealService);
        var announcementService = new AnnouncementService();
        var trickService = new TrickService(
            new PlayRules(),
            announcementService);

        var options = new RuseScoringOptions();
        var scoringRules = new RuseScoringRules(options);

        var scoringService = new ScoringService(
            scoringRules,
            announcementService);

        _manager = new RoomManager(
            dealService,
            biddingService,
            trickService,
            scoringService,
            announcementService,
            new DropCardsService(),
            options);

        var room = _manager.CreateRoom("conn-1", "North");
        _roomCode = room.Code;

        _manager.JoinRoom("conn-2", _roomCode, "West");
        _manager.JoinRoom("conn-3", _roomCode, "South");
        _manager.JoinRoom("conn-4", _roomCode, "East");

        _manager.StartGameAfterCut("conn-1");
    }

    [Test]
    public void WrongPlayerCannotBid()
    {
        // West must act first because North is the dealer.
        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitBid(
                "conn-1",
                new BidRequest("Pass")));
    }

    [Test]
    public void FinalContractCallersRemainInPrivateSnapshotsAfterReconnection()
    {
        var token = _manager.GetReconnectToken("conn-3");
        var bid = _manager.SubmitBid("conn-2", new BidRequest("Bid", "Hearts"));
        Assert.That(bid.Callout, Is.EqualTo(new PlayerCallout(_roomCode, "West", "Bid", "Hearts")));
        var contra = _manager.SubmitBid("conn-3", new BidRequest("Contra"));
        var recontra = _manager.SubmitBid("conn-4", new BidRequest("Recontra"));
        Assert.That(contra.Callout, Is.EqualTo(new PlayerCallout(_roomCode, "South", "Contra")));
        Assert.That(recontra.Callout, Is.EqualTo(new PlayerCallout(_roomCode, "East", "Recontra")));
        foreach (var id in new[] { "conn-1", "conn-2", "conn-3" })
            _manager.SubmitBid(id, new BidRequest("Pass"));
        _manager.Disconnect("conn-3");
        _manager.Reconnect("new-south", _roomCode, token);
        var bidding = _manager.SyncRoom("new-south").Bidding!;
        Assert.Multiple(() =>
        {
            Assert.That(bidding.ContractOwnerSeat, Is.EqualTo("West"));
            Assert.That(bidding.ContraSeat, Is.EqualTo("South"));
            Assert.That(bidding.RecontraSeat, Is.EqualTo("East"));
            Assert.That(bidding.ContractMultiplier, Is.EqualTo(4));
        });
    }

    [Test]
    public void PassAdvancesToNextPlayer()
    {
        var result = _manager.SubmitBid(
            "conn-2",
            new BidRequest("Pass"));

        Assert.Multiple(() =>
        {
            Assert.That(result.PublicState.Phase, Is.EqualTo("Bidding"));
            Assert.That(result.PublicState.CurrentPlayerSeat,
                Is.EqualTo("South"));
            Assert.That(result.PublicState.ConsecutivePasses,
                Is.EqualTo(1));
            Assert.That(result.PrivateSnapshots, Is.Null);
            Assert.That(result.Callout, Is.EqualTo(new PlayerCallout(_roomCode, "West", "Pass")));
        });
    }

    [Test]
    public void AcceptedContractDealsRemainingThreeCards()
    {
        _manager.SubmitBid(
            "conn-2",
            new BidRequest("Bid", "Hearts"));

        _manager.SubmitBid(
            "conn-3",
            new BidRequest("Pass"));

        _manager.SubmitBid(
            "conn-4",
            new BidRequest("Pass"));

        var result = _manager.SubmitBid(
            "conn-1",
            new BidRequest("Pass"));

        Assert.Multiple(() =>
        {
            Assert.That(result.PublicState.Phase,
                Is.EqualTo("Playing"));

            Assert.That(result.PublicState.Contract,
                Is.EqualTo("Hearts"));

            Assert.That(result.PublicState.ContractOwnerSeat,
                Is.EqualTo("West"));

            Assert.That(result.PrivateSnapshots,
                Is.Not.Null);
        });

        Assert.That(
            result.PrivateSnapshots!.Values.All(
                snapshot => snapshot.YourHand.Count == 8),
            Is.True);
    }

    [Test]
    public void FourPassesTriggerRedealWithNextDealer()
    {
        _manager.SubmitBid(
            "conn-2",
            new BidRequest("Pass"));

        _manager.SubmitBid(
            "conn-3",
            new BidRequest("Pass"));

        _manager.SubmitBid(
            "conn-4",
            new BidRequest("Pass"));

        var result = _manager.SubmitBid(
            "conn-1",
            new BidRequest("Pass"));

        Assert.Multiple(() =>
        {
            Assert.That(result.PublicState.Phase,
                Is.EqualTo("Cutting"));

            // The old dealer was North.
            Assert.That(result.PublicState.DealerSeat,
                Is.EqualTo("West"));

            // The player before the new dealer cuts first.
            Assert.That(result.PublicState.CurrentPlayerSeat,
                Is.EqualTo("North"));

            Assert.That(result.PublicState.HighestBid, Is.Null);
            Assert.That(result.PublicState.ConsecutivePasses, Is.Zero);
        });

        var privateSnapshots = result.PrivateSnapshots;

        Assert.That(privateSnapshots, Is.Not.Null);

        Assert.That(
            privateSnapshots!.Values.All(
                snapshot => snapshot.YourHand.Count == 0),
            Is.True);
    }

    [Test]
    public void IllegalBidDoesNotAdvanceTurn()
    {
        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitBid(
                "conn-2",
                new BidRequest("Bid", "InvalidContract")));

        // West should still be able to make the first bid.
        var result = _manager.SubmitBid(
            "conn-2",
            new BidRequest("Bid", "Clubs"));

        Assert.That(result.PublicState.HighestBid,
            Is.EqualTo("Clubs"));
    }

    [Test]
    public void AnotherPlayerCannotRequestMyHandThroughBidding()
    {
        var result = _manager.SubmitBid(
            "conn-2",
            new BidRequest("Pass"));

        Assert.That(result.PrivateSnapshots, Is.Null);

        // The bidding event contains public information only.
        Assert.That(result.PublicState,
            Is.TypeOf<BiddingSnapshot>());
    }
}
