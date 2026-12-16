using BelotRuse.Game.Announcements;
using BelotRuse.Game.Bots;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using BelotRuse.Game.Tricks;

namespace BelotRuse.Tests.Bots;

public sealed class BeloteBotTests
{
    // No time limit, so a choice depends only on the seed.
    private readonly BeloteBot _bot = new() { HardTimeLimitMilliseconds = null };
    private static Card C(Suit suit, Rank rank) => new(suit, rank);

    [Test]
    public void BidsStrongTrumpControlButPassesAWeakHandAndItsPartnersBid()
    {
        Card[] strong = [C(Suit.Hearts, Rank.Jack), C(Suit.Hearts, Rank.Nine),
            C(Suit.Hearts, Rank.Seven), C(Suit.Hearts, Rank.Eight), C(Suit.Clubs, Rank.Seven)];
        string[] actions = ["Pass", "Bid"];
        string[] contracts = Enum.GetNames<ContractType>();
        Assert.That(_bot.ChooseBid(strong, PlayerSeat.North, null, null, actions, contracts),
            Is.EqualTo(BidAction.Bid(ContractType.Hearts)));
        Card[] weak = [C(Suit.Hearts, Rank.Seven), C(Suit.Hearts, Rank.Eight),
            C(Suit.Clubs, Rank.Seven), C(Suit.Spades, Rank.Eight), C(Suit.Diamonds, Rank.Queen)];
        Assert.That(_bot.ChooseBid(weak, PlayerSeat.North, null, null, actions, contracts), Is.EqualTo(BidAction.Pass()));
        Assert.That(_bot.ChooseBid(strong, PlayerSeat.North, ContractType.Spades, PlayerSeat.South,
            actions, ["NoTrump", "AllTrump"]), Is.EqualTo(BidAction.Pass()));
    }

    [Test]
    public void EasyBotsNeedAClearMarginToBidAndNeverDouble()
    {
        string[] contracts = Enum.GetNames<ContractType>();
        Card[] fair = [C(Suit.Hearts, Rank.Jack), C(Suit.Hearts, Rank.Nine),
            C(Suit.Hearts, Rank.Seven), C(Suit.Hearts, Rank.Eight), C(Suit.Clubs, Rank.Seven)];
        Assert.That(_bot.ChooseBid(fair, PlayerSeat.North, null, null, ["Pass", "Bid"], contracts),
            Is.EqualTo(BidAction.Bid(ContractType.Hearts)));
        Assert.That(_bot.ChooseBid(fair, PlayerSeat.North, null, null, ["Pass", "Bid"], contracts, BotLevel.Easy),
            Is.EqualTo(BidAction.Pass()));

        Card[] monster = [C(Suit.Hearts, Rank.Jack), C(Suit.Hearts, Rank.Nine), C(Suit.Hearts, Rank.Ace),
            C(Suit.Hearts, Rank.Ten), C(Suit.Hearts, Rank.King)];
        Assert.That(_bot.ChooseBid(monster, PlayerSeat.North, null, null, ["Pass", "Bid"], contracts, BotLevel.Easy),
            Is.EqualTo(BidAction.Bid(ContractType.Hearts)));

        Card[] spades = monster.Select(card => C(Suit.Spades, card.Rank)).ToArray();
        Assert.That(_bot.ChooseBid(spades, PlayerSeat.North, ContractType.Spades, PlayerSeat.West, ["Pass", "Contra"], []),
            Is.EqualTo(BidAction.Contra()));
        Assert.That(_bot.ChooseBid(spades, PlayerSeat.North, ContractType.Spades, PlayerSeat.West, ["Pass", "Contra"], [],
            BotLevel.Easy), Is.EqualTo(BidAction.Pass()));
    }

    [Test]
    public void EasyBotsPlayOnlyLegalCardsButVaryTheirChoices()
    {
        var game = CreateGame(ContractType.AllTrump, 99);
        var legal = new PlayRules().GetLegalCards(game, PlayerSeat.North);
        var view = new BotObservation(PlayerSeat.North, game.GetPlayer(PlayerSeat.North).Hand.ToArray(),
            game.Players.ToDictionary(player => player.Seat, player => player.Hand.Count),
            game.Contract!.Value, PlayerSeat.North, null, [], []);
        var choices = Enumerable.Range(0, 60)
            .Select(seed => _bot.ChooseCard(view, legal, seed, BotLevel.Easy)).ToArray();
        Assert.That(choices, Is.All.Matches<Card>(card => legal.Contains(card)));
        Assert.That(choices.Distinct().Count(), Is.GreaterThan(1));
    }

    [Test]
    public void PrefersNoTrumpWithAcesAndOnlyUsesAvailableBidActions()
    {
        Card[] aces = Enum.GetValues<Suit>().Select(suit => C(suit, Rank.Ace))
            .Append(C(Suit.Clubs, Rank.Ten)).ToArray();
        var choice = _bot.ChooseBid(aces, PlayerSeat.North, null, null, ["Pass", "Bid"], Enum.GetNames<ContractType>());
        Assert.That(choice, Is.EqualTo(BidAction.Bid(ContractType.NoTrump)));
        Assert.That(_bot.ChooseBid(aces, PlayerSeat.North, ContractType.AllTrump, PlayerSeat.South,
            ["Pass"], []), Is.EqualTo(BidAction.Pass()));
        Assert.That(_bot.ChooseBid(aces, PlayerSeat.North, null, null,
            ["Pass"], ["NoTrump"]), Is.EqualTo(BidAction.Pass()));
    }

    [Test]
    public void ChoosesTheBestNonOverlappingDeclarations()
    {
        var carre = new AvailableAnnouncement(AnnouncementKind.FourOfAKind, null, null, Rank.King, 100,
            Enum.GetValues<Suit>().Select(suit => C(suit, Rank.King)).ToArray());
        AvailableAnnouncement Quint(Suit suit) => new(AnnouncementKind.Sequence, suit, Rank.Nine, null, 100,
            new[] { Rank.Nine, Rank.Ten, Rank.Jack, Rank.Queen, Rank.King }.Select(rank => C(suit, rank)).ToArray());
        var quints = new[] { Quint(Suit.Clubs), Quint(Suit.Hearts) };
        var chosen = _bot.ChooseAnnouncements([carre, .. quints]);
        Assert.That(chosen.Sum(claim => claim.Points), Is.EqualTo(200));
        Assert.That(chosen, Is.EquivalentTo(quints));
    }

    [Test]
    public void SamePublicObservationProducesTheSameChoiceRegardlessOfHiddenHands([Values] BotLevel level)
    {
        var game = CreateGame(ContractType.AllTrump, 99);
        BotObservation Observe() => new(PlayerSeat.North, game.GetPlayer(PlayerSeat.North).Hand.ToArray(),
            game.Players.ToDictionary(player => player.Seat, player => player.Hand.Count),
            game.Contract!.Value, PlayerSeat.North, null, [], []);
        var legal = new PlayRules().GetLegalCards(game, PlayerSeat.North);
        var first = _bot.ChooseCard(Observe(), legal, seed: 7, level: level);
        var west = game.GetPlayer(PlayerSeat.West);
        var east = game.GetPlayer(PlayerSeat.East);
        var westCards = west.Hand.ToArray();
        var eastCards = east.Hand.ToArray();
        west.ClearHand();
        east.ClearHand();
        foreach (var card in eastCards) west.AddCard(card);
        foreach (var card in westCards) east.AddCard(card);
        Assert.That(_bot.ChooseCard(Observe(), legal, seed: 7, level: level), Is.EqualTo(first));
    }

    [Test]
    public void FeedsPointsToAWinningPartnerWhenTheLastTrickIsLikelyLost()
    {
        Card[] hand = [C(Suit.Spades, Rank.Ace), C(Suit.Diamonds, Rank.Seven)];
        var view = Endgame(hand, ContractType.AllTrump, Rank.Jack);
        Assert.That(_bot.ChooseCard(view, hand, seed: 18), Is.EqualTo(hand[0]));
    }

    [Test]
    public void SavesTheMasterTrumpWhenPartnerAlreadyWins()
    {
        Card[] hand = [C(Suit.Spades, Rank.Jack), C(Suit.Diamonds, Rank.Seven)];
        var view = Endgame(hand, ContractType.Spades, Rank.Ace);
        Assert.That(_bot.ChooseCard(view, hand, seed: 18), Is.EqualTo(hand[1]));
    }

    private static BotObservation Endgame(Card[] hand, ContractType contract, Rank partnerCard)
    {
        var current = new Trick(PlayerSeat.North);
        current.AddPlay(new PlayedCard(PlayerSeat.North, C(Suit.Hearts, Rank.Seven)));
        current.AddPlay(new PlayedCard(PlayerSeat.West, C(Suit.Hearts, partnerCard)));
        current.AddPlay(new PlayedCard(PlayerSeat.South, C(Suit.Hearts, Rank.Eight)));
        Card[] remaining = [C(Suit.Clubs, Rank.Jack), C(Suit.Clubs, Rank.Nine), C(Suit.Clubs, Rank.Seven)];
        var pastCards = Enum.GetValues<Suit>().SelectMany(suit => Enum.GetValues<Rank>().Select(rank => C(suit, rank)))
            .Except(hand).Except(remaining).Except(current.Plays.Select(play => play.Card)).ToList();
        var past = new List<Trick>();
        for (var index = 0; index < 6; index++)
        {
            var trick = new Trick(PlayerSeat.North);
            var lead = pastCards.First(card => card.Suit != Suit.Clubs);
            pastCards.Remove(lead);
            trick.AddPlay(new PlayedCard(PlayerSeat.North, lead));
            foreach (var seat in new[] { PlayerSeat.West, PlayerSeat.South, PlayerSeat.East })
            {
                var card = pastCards.OrderBy(card => card.Suit == Suit.Clubs ? 0 : 1).First();
                pastCards.Remove(card);
                trick.AddPlay(new PlayedCard(seat, card));
            }
            past.Add(trick);
        }
        return new BotObservation(PlayerSeat.East, hand, new Dictionary<PlayerSeat, int>
        {
            [PlayerSeat.North] = 1, [PlayerSeat.West] = 1, [PlayerSeat.South] = 1, [PlayerSeat.East] = 2
        }, contract, PlayerSeat.West, current, past, []);
    }

    [Test]
    public void CompletesLegalDealsAgainstALegalBaseline([Values] ContractType contract)
    {
        var game = CreateGame(contract, 100 + (int)contract);
        var rules = new PlayRules();
        var tricks = new TrickService(rules, new AnnouncementService());
        var watch = System.Diagnostics.Stopwatch.StartNew();
        while (game.Phase == GamePhase.Playing)
        {
            var seat = game.CurrentPlayerSeat;
            var legal = rules.GetLegalCards(game, seat);
            var view = new BotObservation(seat, game.GetPlayer(seat).Hand,
                game.Players.ToDictionary(player => player.Seat, player => player.Hand.Count),
                contract, PlayerSeat.North, game.CurrentTrick, game.CompletedTricks, []);
            var card = seat.GetTeam() == TeamId.NorthSouth
                ? _bot.ChooseCard(view, legal, seed: game.CompletedTricks.Count + (int)seat)
                : legal.OrderBy(card => CardPointValues.GetPoints(card, contract)).First();
            Assert.That(legal, Does.Contain(card));
            tricks.PlayCard(game, seat, card);
        }
        var points = game.CompletedTricks.Where(trick => CardRules.GetWinningPlay(trick, contract).Seat.GetTeam() == TeamId.NorthSouth)
            .SelectMany(trick => trick.Plays).Sum(play => CardPointValues.GetPoints(play.Card, contract));
        TestContext.Out.WriteLine($"{contract}: bot team card points {points}, elapsed {watch.ElapsedMilliseconds} ms");
        Assert.That(game.CompletedTricks, Has.Count.EqualTo(8));
        Assert.That(game.CompletedTricks.SelectMany(trick => trick.Plays).Select(play => play.Card).Distinct().Count(), Is.EqualTo(32));
        Assert.That(game.Players.All(player => player.Hand.Count == 0), Is.True);
    }

    private static GameState CreateGame(ContractType contract, int seed)
    {
        var random = new Random(seed);
        var cards = Enum.GetValues<Suit>().SelectMany(suit => Enum.GetValues<Rank>().Select(rank => C(suit, rank)))
            .OrderBy(_ => random.Next()).ToArray();
        var players = Enum.GetValues<PlayerSeat>().Select(seat =>
        {
            var player = new GamePlayer(Guid.NewGuid(), seat.ToString(), seat);
            foreach (var card in cards.Skip((int)seat * 8).Take(8)) player.AddCard(card);
            return player;
        }).ToArray();
        return new GameState(players, PlayerSeat.East, [])
        {
            Phase = GamePhase.Playing, Contract = contract, ContractOwnerSeat = PlayerSeat.North,
            CurrentPlayerSeat = PlayerSeat.North
        };
    }
}
