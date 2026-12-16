using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Tricks;

namespace BelotRuse.Tests.Bots;

// Plays an experienced player makes without thinking; every level that looks ahead must make them too.
public sealed class BeloteBotPlayTests
{
    private readonly BeloteBot _bot = new() { HardTimeLimitMilliseconds = null };

    private static Card C(string name)
    {
        var rank = name[..^1] switch
        {
            "7" => Rank.Seven, "8" => Rank.Eight, "9" => Rank.Nine, "10" => Rank.Ten,
            "J" => Rank.Jack, "Q" => Rank.Queen, "K" => Rank.King, "A" => Rank.Ace,
            _ => throw new ArgumentException(name)
        };
        var suit = name[^1] switch { 'C' => Suit.Clubs, 'D' => Suit.Diamonds, 'H' => Suit.Hearts, 'S' => Suit.Spades, _ => throw new ArgumentException(name) };
        return new Card(suit, rank);
    }

    private static Card[] Hand(string names) => [.. names.Split(' ').Select(C)];

    // The first trick of a deal, South to play. Seats play North, West, South, East.
    private static BotObservation FirstTrick(string hand, ContractType contract, PlayerSeat caller, PlayerSeat leader, params string[] plays)
    {
        var trick = new Trick(leader);
        var seat = leader;
        foreach (var play in plays)
        {
            trick.AddPlay(new PlayedCard(seat, C(play)));
            seat = seat.NextCounterClockwise();
        }
        Assert.That(seat, Is.EqualTo(PlayerSeat.South), "the scenario must reach South");
        var counts = Enum.GetValues<PlayerSeat>().ToDictionary(player => player,
            player => trick.Plays.Any(play => play.Seat == player) ? 7 : 8);
        return new BotObservation(PlayerSeat.South, Hand(hand), counts, contract, caller, trick, [], []);
    }

    private static IReadOnlyList<Card> Legal(BotObservation view)
    {
        var lead = view.CurrentTrick!.LeadSuit;
        var follow = view.Hand.Where(card => card.Suit == lead).ToArray();
        return follow.Length > 0 ? follow : view.Hand;
    }

    [Test]
    public void UnderPartnersJackInAllTrumpsKeepsTheNineAndPlaysLow([Values(BotLevel.Normal, BotLevel.Hard)] BotLevel level)
    {
        var view = FirstTrick("9S 8S AH 10H KD QD 7C 8C", ContractType.AllTrump, PlayerSeat.North, PlayerSeat.North, "JS", "7S");
        for (var seed = 0; seed < 5; seed++)
            Assert.That(_bot.ChooseCard(view, Legal(view), seed, level), Is.EqualTo(C("8S")), $"seed {seed}");
    }

    [Test]
    public void NeverThrowsAJackAwayWhenItCannotFollowSuit([Values(BotLevel.Normal, BotLevel.Hard)] BotLevel level)
    {
        // West (an opponent) leads hearts; South has none and must throw something.
        var view = FirstTrick("JC 9C JD 8D 7S 8S QS 7D", ContractType.AllTrump, PlayerSeat.North, PlayerSeat.West, "AH");
        for (var seed = 0; seed < 5; seed++)
        {
            var card = _bot.ChooseCard(view, Legal(view), seed, level);
            Assert.That(card.Rank, Is.Not.EqualTo(Rank.Jack), $"seed {seed}");
            Assert.That(card, Is.Not.EqualTo(C("9C")), $"seed {seed}: the nine under its own jack is a sure trick too");
        }
    }

    [Test]
    public void LeadsBackToThePartnersNineAfterTheJackHasWon([Values(BotLevel.Normal, BotLevel.Hard)] BotLevel level)
    {
        // North led the jack of spades and won; South followed small, so the nine is still out, likely with South.
        var first = new Trick(PlayerSeat.North);
        first.AddPlay(new PlayedCard(PlayerSeat.North, C("JS")));
        first.AddPlay(new PlayedCard(PlayerSeat.West, C("7S")));
        first.AddPlay(new PlayedCard(PlayerSeat.South, C("8S")));
        first.AddPlay(new PlayedCard(PlayerSeat.East, C("KS")));
        var counts = Enum.GetValues<PlayerSeat>().ToDictionary(player => player, _ => 7);
        var view = new BotObservation(PlayerSeat.North, Hand("QS 7H 8H 8D 7D 7C 8C"), counts, ContractType.AllTrump,
            PlayerSeat.North, new Trick(PlayerSeat.North), [first], []);
        for (var seed = 0; seed < 5; seed++)
            Assert.That(_bot.ChooseCard(view, view.Hand, seed, level), Is.EqualTo(C("QS")), $"seed {seed}");
    }

    [TestCase("JS JH 7D 8C KC")]
    [TestCase("JS AS JH AH 7C")]
    [TestCase("JS 9H 7H AD KC")]
    [TestCase("JS 7S 8S 9H AH")]
    public void HardDoesNotCallAllTrumpsOnLooseJacks(string hand)
    {
        var bid = _bot.ChooseBid(Hand(hand), PlayerSeat.South, null, null, ["Bid", "Pass"], Enum.GetNames<ContractType>(), BotLevel.Hard);
        Assert.That(bid.Contract, Is.Not.EqualTo(ContractType.AllTrump));
    }

    [TestCase("JS 9S AS JH 9H")]
    [TestCase("JS 9S JH 9H 7C")]
    [TestCase("JS JH JD 9D 8C")]
    public void CallsAllTrumpsWithJacksAndTheirNines(string hand)
    {
        foreach (var level in new[] { BotLevel.Normal, BotLevel.Hard })
        {
            var bid = _bot.ChooseBid(Hand(hand), PlayerSeat.South, null, null, ["Bid", "Pass"], Enum.GetNames<ContractType>(), level);
            Assert.That(bid.Contract, Is.EqualTo(ContractType.AllTrump), level.ToString());
        }
    }
}
