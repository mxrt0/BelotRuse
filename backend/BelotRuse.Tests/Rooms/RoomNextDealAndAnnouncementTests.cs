
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomNextDealAndAnnouncementTests
{
    private RoomManager _manager = null!;
    private string _roomCode = null!;

    private const string North = "conn-1";
    private const string West = "conn-2";
    private const string South = "conn-3";
    private const string East = "conn-4";

    private static readonly Dictionary<string, string> Connections = new()
    {
        ["North"] = North,
        ["West"] = West,
        ["South"] = South,
        ["East"] = East
    };

    [SetUp]
    public void SetUp()
    {
        _manager = CreateRoomManager();

        var room = _manager.CreateRoom(North, "North");
        _roomCode = room.Code;

        _manager.JoinRoom(West, _roomCode, "West");
        _manager.JoinRoom(South, _roomCode, "South");
        _manager.JoinRoom(East, _roomCode, "East");

        _manager.StartGameAfterCut(North);
    }

    // ----------------------------------------
    // NEXT-DEAL VALIDATION
    // ----------------------------------------

    [Test]
    public void CannotStartNextDealBeforeScoring()
    {
        Assert.Throws<InvalidOperationException>(() =>
            _manager.StartNextDealAfterCut(North));
    }

    [Test]
    public void NonHostCannotStartNextDeal()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        Assert.Throws<InvalidOperationException>(() =>
            _manager.StartNextDealAfterCut(West));
    }

    [Test]
    public void NextDealRotatesDealer()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        var nextDeal = _manager.StartNextDealAfterCut(North);

        Assert.Multiple(() =>
        {
            Assert.That(
                nextDeal.PublicState.Phase,
                Is.EqualTo("Bidding"));

            // The previous dealer was North.
            Assert.That(
                nextDeal.PublicState.DealerSeat,
                Is.EqualTo("West"));

            // South acts after the new dealer, West.
            Assert.That(
                nextDeal.PublicState.CurrentPlayerSeat,
                Is.EqualTo("South"));
        });
    }

    [Test]
    public void NextDealDistributesFiveNewCardsPerPlayer()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        var result = _manager.StartNextDealAfterCut(North);

        Assert.That(
            result.PrivateSnapshots,
            Has.Count.EqualTo(4));

        foreach (var snapshot in result.PrivateSnapshots.Values)
        {
            Assert.Multiple(() =>
            {
                Assert.That(snapshot.YourHand, Has.Count.EqualTo(5));
                Assert.That(snapshot.Phase, Is.EqualTo("Bidding"));

                Assert.That(
                    snapshot.Players.All(p => p.CardCount == 5),
                    Is.True);
            });
        }

        var allCards = result.PrivateSnapshots.Values
            .SelectMany(snapshot => snapshot.YourHand)
            .ToArray();

        Assert.That(allCards, Has.Length.EqualTo(20));
        Assert.That(allCards.Distinct(), Has.Exactly(20).Items);
    }

    [Test]
    public void NextDealPreservesMatchScores()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        var before = _manager.GetMatchScore(North);

        _manager.StartNextDealAfterCut(North);

        var after = _manager.GetMatchScore(North);

        Assert.Multiple(() =>
        {
            Assert.That(
                after.NorthSouthScore,
                Is.EqualTo(before.NorthSouthScore));

            Assert.That(
                after.WestEastScore,
                Is.EqualTo(before.WestEastScore));

            Assert.That(
                after.PendingHangingPoints,
                Is.EqualTo(before.PendingHangingPoints));

            Assert.That(
                after.MatchWinner,
                Is.EqualTo(before.MatchWinner));
        });
    }

    [Test]
    public void CannotStartSameNextDealTwice()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        _manager.StartNextDealAfterCut(North);

        Assert.Throws<InvalidOperationException>(() =>
            _manager.StartNextDealAfterCut(North));
    }

    [Test]
    public void NewDealResetsBiddingState()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        var result = _manager.StartNextDealAfterCut(North);
        var bidding = result.PublicState;

        Assert.Multiple(() =>
        {
            Assert.That(bidding.HighestBid, Is.Null);
            Assert.That(bidding.HighestBidderSeat, Is.Null);
            Assert.That(bidding.Contract, Is.Null);
            Assert.That(bidding.ContractOwnerSeat, Is.Null);
            Assert.That(bidding.ContractMultiplier, Is.EqualTo(1));
            Assert.That(bidding.ConsecutivePasses, Is.Zero);
        });
    }

    [Test]
    public void NewDealAllowsBiddingAgain()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        _manager.StartNextDealAfterCut(North);

        // West is now the dealer. South acts first.
        var result = _manager.SubmitBid(
            South,
            new BidRequest("Bid", "Clubs"));

        Assert.Multiple(() =>
        {
            Assert.That(
                result.PublicState.HighestBid,
                Is.EqualTo("Clubs"));

            Assert.That(
                result.PublicState.HighestBidderSeat,
                Is.EqualTo("South"));
        });
    }

    // ----------------------------------------
    // ANNOUNCEMENT VALIDATION
    // ----------------------------------------

    [Test]
    public void CannotAnnounceDuringBidding()
    {
        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Sequence",
                    Suit: "Hearts",
                    StartingRank: "Seven")));
    }

    [Test]
    public void CannotAnnounceAfterDealIsScored()
    {
        AcceptHeartsContract();
        FinishCurrentDeal();

        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Sequence",
                    Suit: "Hearts",
                    StartingRank: "Seven")));
    }

    [Test]
    public void InvalidAnnouncementKindIsRejected()
    {
        AcceptHeartsContract();

        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Unknown")));
    }

    [Test]
    public void SequenceRequiresValidSuit()
    {
        AcceptHeartsContract();

        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Sequence",
                    Suit: "InvalidSuit",
                    StartingRank: "Seven")));
    }

    [Test]
    public void SequenceRequiresValidStartingRank()
    {
        AcceptHeartsContract();

        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Sequence",
                    Suit: "Hearts",
                    StartingRank: "InvalidRank")));
    }

    [Test]
    public void FourOfAKindRequiresValidRank()
    {
        AcceptHeartsContract();

        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "FourOfAKind",
                    Rank: "InvalidRank")));
    }

    [Test]
    public void WrongPlayerCannotAnnounce()
    {
        AcceptHeartsContract();

        // West must play first.
        // North cannot announce yet, regardless of their hand.
        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitAnnouncement(
                North,
                new AnnouncementRequest(
                    Kind: "Sequence",
                    Suit: "Hearts",
                    StartingRank: "Seven")));
    }

    [Test]
    public void AnnouncementDoesNotAdvanceTurn()
    {
        AcceptHeartsContract();

        // Even if the declaration is rejected because West
        // doesn't own the combination, the turn must not advance.
        try
        {
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Sequence",
                    Suit: "Hearts",
                    StartingRank: "Seven"));
        }
        catch (InvalidOperationException)
        {
            // The random hand may not contain this sequence.
        }

        var state = _manager.GetMyGame(West);

        Assert.That(
            state.CurrentPlayerSeat,
            Is.EqualTo("West"));

        Assert.That(state.YourHand, Has.Count.EqualTo(8));
    }

    [Test]
    public void SuccessfulSequenceAnnouncementReturnsCorrectPublicData()
    {
        // Our real DealService shuffles cards, so we search
        // successive independent deals for a playable sequence.
        // This tests the API-to-engine integration.
        const int maxAttempts = 200;

        AnnouncementUpdate? successful = null;
        GameSnapshot? playerState = null;

        for (int attempt = 0; attempt < maxAttempts; attempt++)
        {
            if (attempt > 0)
            {
                SetUp();
            }

            AcceptHeartsContract();

            var snapshot = _manager.GetMyGame(West);

            foreach (var request in FindSequences(snapshot.YourHand))
            {
                try
                {
                    successful = _manager.SubmitAnnouncement(
                        West,
                        request);

                    playerState = _manager.GetMyGame(West);
                    break;
                }
                catch (InvalidOperationException)
                {
                    // The engine may reject this candidate.
                }
            }

            if (successful is not null)
            {
                break;
            }
        }

        Assert.That(
            successful,
            Is.Not.Null,
            "No valid sequence was found in 200 random deals.");

        Assert.Multiple(() =>
        {
            Assert.That(successful!.RoomCode, Is.EqualTo(_roomCode));
            Assert.That(successful.Seat, Is.EqualTo("West"));
            Assert.That(successful.Kind, Is.EqualTo("Sequence"));
            Assert.That(successful.Cards.Count, Is.GreaterThanOrEqualTo(3));
            Assert.That(successful.Points, Is.GreaterThan(0));

            // Declaration does not play a card.
            Assert.That(playerState!.YourHand, Has.Count.EqualTo(8));
            Assert.That(playerState.CurrentPlayerSeat, Is.EqualTo("West"));
        });
    }

    // ----------------------------------------
    // TEST HELPERS
    // ----------------------------------------

    private static RoomManager CreateRoomManager()
    {
        var dealService = new DealService();
        var biddingService = new BiddingService(dealService);
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();

        var trickService = new TrickService(new PlayRules(), announcements);

        var scoringService = new ScoringService(
            new RuseScoringRules(options),
            announcements);

        return new RoomManager(
            dealService,
            biddingService,
            trickService,
            scoringService,
            announcements,
            new DropCardsService(),
            options);
    }

    private void AcceptHeartsContract()
    {
        _manager.SubmitBid(
            West,
            new BidRequest("Bid", "Hearts"));

        _manager.SubmitBid(
            South,
            new BidRequest("Pass"));

        _manager.SubmitBid(
            East,
            new BidRequest("Pass"));

        var result = _manager.SubmitBid(
            North,
            new BidRequest("Pass"));

        Assert.That(
            result.PublicState.Phase,
            Is.EqualTo("Playing"));
    }

    private void FinishCurrentDeal()
    {
        const int cardsPerDeal = 32;

        CardPlaySubmissionResult? lastResult = null;

        for (int i = 0; i < cardsPerDeal; i++)
        {
            var currentSeat =
                lastResult?.PublicState.CurrentPlayerSeat ?? "West";

            var connectionId = Connections[currentSeat];
            var state = _manager.GetMyGame(connectionId);

            CardPlaySubmissionResult? successfulPlay = null;

            foreach (var card in state.YourHand)
            {
                try
                {
                    successfulPlay = _manager.SubmitCard(
                        connectionId,
                        new CardPlayRequest(
                            card.Suit,
                            card.Rank));

                    break;
                }
                catch (InvalidOperationException)
                {
                    // The card is not legal in this trick.
                    // Try another card from the same hand.
                }
            }

            Assert.That(
                successfulPlay,
                Is.Not.Null,
                $"No legal card found on play {i + 1}.");

            lastResult = successfulPlay;
        }

        Assert.That(lastResult, Is.Not.Null);

        Assert.Multiple(() =>
        {
            Assert.That(lastResult!.PublicState.DealCompleted, Is.True);

            Assert.That(
                lastResult.PublicState.Phase,
                Is.EqualTo("Scoring"));

            Assert.That(
                lastResult.PublicState.CompletedTrickCount,
                Is.EqualTo(8));

            Assert.That(
                lastResult.PublicState.DealScore,
                Is.Not.Null);
        });

        foreach (var connectionId in Connections.Values)
        {
            var state = _manager.GetMyGame(connectionId);

            Assert.That(
                state.YourHand,
                Is.Empty);
        }
    }

    private static IEnumerable<AnnouncementRequest> FindSequences(
        IReadOnlyList<CardDto> hand)
    {
        var rankOrder = new[]
        {
            "Seven",
            "Eight",
            "Nine",
            "Ten",
            "Jack",
            "Queen",
            "King",
            "Ace"
        };

        var suits = new[]
        {
            "Clubs",
            "Diamonds",
            "Hearts",
            "Spades"
        };

        foreach (var suit in suits)
        {
            var ranks = hand
                .Where(c => c.Suit == suit)
                .Select(c => c.Rank)
                .ToHashSet();

            for (int i = 0; i <= rankOrder.Length - 3; i++)
            {
                if (ranks.Contains(rankOrder[i]) &&
                    ranks.Contains(rankOrder[i + 1]) &&
                    ranks.Contains(rankOrder[i + 2]))
                {
                    yield return new AnnouncementRequest(
                        Kind: "Sequence",
                        Suit: suit,
                        StartingRank: rankOrder[i]);
                }
            }
        }
    }
}
