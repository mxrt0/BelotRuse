using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using BelotRuse.Game.Tricks;

namespace BelotRuse.Game.Bots;

// Only the bot's own cards and information visible at the table enter a decision.
public sealed record BotObservation(PlayerSeat Seat, IReadOnlyList<Card> Hand,
    IReadOnlyDictionary<PlayerSeat, int> HandCounts, ContractType Contract, PlayerSeat ContractOwner,
    Trick? CurrentTrick, IReadOnlyList<Trick> CompletedTricks, IReadOnlyList<AnnouncementClaim> Announcements);

public sealed class BeloteBot
{
    private readonly PlayRules _rules = new();
    private readonly TrickService _tricks = new(new PlayRules(), new AnnouncementService());
    private static readonly Card[] Deck = Enum.GetValues<Suit>()
        .SelectMany(suit => Enum.GetValues<Rank>().Select(rank => new Card(suit, rank))).ToArray();

    // Easy bots need a stronger hand to call and never double.
    private const double EasyBidMargin = 4;
    private const double EasyRandomPlayChance = .4;

    // Hard bots bid like Normal ones but look further in play: more sampled layouts per card, each scored
    // as the real deal is (made or "вътре"). Simulated bidding was tried and lost clearly to the hand-strength rule.
    internal const int HardPlaySamples = 32;

    public BidAction ChooseBid(IReadOnlyList<Card> hand, PlayerSeat seat, ContractType? highest,
        PlayerSeat? highestBidder, IReadOnlyList<string> actions, IReadOnlyList<string> contracts,
        BotLevel level = BotLevel.Normal)
    {
        var partnerCalled = highestBidder?.GetTeam() == seat.GetTeam();
        var margin = level == BotLevel.Easy ? EasyBidMargin : 0;
        if (highest is { } contract && level != BotLevel.Easy)
        {
            var power = BidPower(hand, contract);
            if (actions.Contains("Recontra") && power >= Threshold(contract) + 3) return BidAction.Recontra();
            if (actions.Contains("Contra") && power >= Threshold(contract) + 8) return BidAction.Contra();
        }
        if (partnerCalled || !actions.Contains("Bid")) return BidAction.Pass();
        var bid = contracts.Select(Enum.Parse<ContractType>)
            .Select(contract => (Contract: contract, Margin: BidPower(hand, contract) - Threshold(contract)))
            .Where(candidate => candidate.Margin >= margin)
            .OrderByDescending(candidate => candidate.Margin).ThenByDescending(candidate => candidate.Contract)
            .ToArray();
        return bid.Length > 0 ? BidAction.Bid(bid[0].Contract) : BidAction.Pass();
    }

    private static double Threshold(ContractType contract) => contract switch
    {
        ContractType.AllTrump => 17,
        ContractType.NoTrump => 15,
        _ => 18
    };

    private static double BidPower(IReadOnlyList<Card> hand, ContractType contract)
    {
        double power = 0;
        var trump = CardRules.GetTrumpSuit(contract);
        foreach (var suit in Enum.GetValues<Suit>())
        {
            var ranks = hand.Where(card => card.Suit == suit).Select(card => card.Rank).ToHashSet();
            if (contract == ContractType.AllTrump || suit == trump)
            {
                power += ranks.Sum(rank => rank switch
                {
                    Rank.Jack => 8, Rank.Nine => 5.5, Rank.Ace => 4,
                    Rank.Ten => 2, Rank.King => 1, Rank.Queen => .5, _ => .25
                });
                if (ranks.Contains(Rank.Jack) && ranks.Contains(Rank.Nine)) power += 4;
                if (ranks.Contains(Rank.King) && ranks.Contains(Rank.Queen)) power += 2;
                if (ranks.Count >= 3) power += contract == ContractType.AllTrump ? 1 : 3;
            }
            else
            {
                if (ranks.Contains(Rank.Ace)) power += contract == ContractType.NoTrump ? 6 : 3;
                if (ranks.Contains(Rank.Ten)) power += ranks.Contains(Rank.Ace) ? 4 : 1;
                if (ranks.Count >= 3 && ranks.Contains(Rank.Ace)) power += 3;
            }
        }
        if (trump is { } trumpSuit && hand.Count(card => card.Suit == trumpSuit) < 2) power -= 10;
        return power;
    }

    public IReadOnlyList<AvailableAnnouncement> ChooseAnnouncements(IReadOnlyList<AvailableAnnouncement> available)
    {
        var best = new List<AvailableAnnouncement>();
        var selected = new List<AvailableAnnouncement>();
        var bestPoints = -1;
        void Search(int index, int points)
        {
            if (index == available.Count)
            {
                if (points > bestPoints) { bestPoints = points; best = selected.ToList(); }
                return;
            }
            var claim = available[index];
            if (!selected.Any(other => other.Cards.Intersect(claim.Cards).Any()))
            {
                selected.Add(claim);
                Search(index + 1, points + claim.Points);
                selected.RemoveAt(selected.Count - 1);
            }
            Search(index + 1, points);
        }
        Search(0, 0);
        return best;
    }

    public Card ChooseCard(BotObservation observation, IReadOnlyList<Card> legalCards, int? seed = null,
        BotLevel level = BotLevel.Normal)
    {
        if (legalCards.Count == 0) throw new ArgumentException("No legal bot move.", nameof(legalCards));
        if (legalCards.Count == 1) return legalCards[0];
        var random = new Random(seed ?? Random.Shared.Next());
        // Easy bots skip the look-ahead: a quick rule of thumb, or now and then any legal card.
        if (level == BotLevel.Easy)
            return random.NextDouble() < EasyRandomPlayChance
                ? legalCards[random.Next(legalCards.Count)]
                : PolicyForVisibleCards(observation, legalCards);
        var hard = level == BotLevel.Hard;
        var totals = new double[legalCards.Count];
        var samples = 0;
        for (var trial = 0; trial < (hard ? HardPlaySamples : 24); trial++)
        {
            var position = SamplePosition(observation, random);
            if (position is null) continue;
            samples++;
            for (var index = 0; index < legalCards.Count; index++)
            {
                var game = position.CloneForSimulation();
                _tricks.PlayCard(game, observation.Seat, legalCards[index]);
                while (game.Phase == GamePhase.Playing)
                {
                    var legal = _rules.GetLegalCards(game, game.CurrentPlayerSeat);
                    var card = Policy(game, legal);
                    _tricks.PlayCard(game, game.CurrentPlayerSeat, card);
                }
                totals[index] += hard ? EvaluateContract(game, observation.Seat) : Evaluate(game, observation.Seat);
            }
        }
        if (samples == 0) return PolicyForVisibleCards(observation, legalCards);
        return legalCards.Select((card, index) => (Card: card, Value: totals[index] / samples -
            CardPointValues.GetPoints(card, observation.Contract) * .015))
            .OrderByDescending(candidate => candidate.Value).First().Card;
    }

    private GameState? SamplePosition(BotObservation observation, Random random)
    {
        var played = observation.CompletedTricks.SelectMany(trick => trick.Plays)
            .Concat(observation.CurrentTrick?.Plays ?? []).Select(play => play.Card).ToHashSet();
        var hidden = Deck.Except(observation.Hand).Except(played).ToArray();
        var opponents = observation.HandCounts.Keys.Where(seat => seat != observation.Seat).ToArray();
        var known = observation.Announcements.SelectMany(claim => claim.Cards.Select(card => (claim.Seat, Card: card)))
            .Where(item => !played.Contains(item.Card) && item.Seat != observation.Seat)
            .GroupBy(item => item.Card).ToDictionary(group => group.Key, group => group.First().Seat);
        var voids = new HashSet<(PlayerSeat Seat, Suit Suit)>();
        var ceilings = new Dictionary<(PlayerSeat Seat, Suit Suit), int>();
        foreach (var trick in observation.CompletedTricks.Concat(observation.CurrentTrick is { } current ? [current] : []))
        {
            var prefix = new Trick(trick.LeaderSeat);
            foreach (var play in trick.Plays)
            {
                if (prefix.Plays.Count > 0)
                {
                    var lead = prefix.LeadSuit!.Value;
                    if (play.Card.Suit != lead) voids.Add((play.Seat, lead));
                    else if (observation.Contract == ContractType.AllTrump || CardRules.GetTrumpSuit(observation.Contract) == lead)
                    {
                        var winning = CardRules.GetWinningPlay(prefix, observation.Contract);
                        if (!CardRules.Beats(play.Card, winning.Card, lead, observation.Contract))
                        {
                            var key = (play.Seat, lead);
                            var ceiling = CardRules.GetStrength(winning.Card, observation.Contract);
                            ceilings[key] = Math.Min(ceilings.GetValueOrDefault(key, int.MaxValue), ceiling);
                        }
                    }
                }
                prefix.AddPlay(play);
            }
        }
        bool Allowed(Card card, PlayerSeat seat) =>
            (!known.TryGetValue(card, out var owner) || owner == seat) &&
            !voids.Contains((seat, card.Suit)) &&
            CardRules.GetStrength(card, observation.Contract) <= ceilings.GetValueOrDefault((seat, card.Suit), int.MaxValue);
        var hands = opponents.ToDictionary(seat => seat, _ => new List<Card>());
        // Place the most constrained cards first, randomizing ties between samples.
        var cards = hidden.OrderBy(_ => random.Next())
            .OrderBy(card => opponents.Count(seat => Allowed(card, seat))).ToArray();
        var nodes = 0;
        bool Assign(int index)
        {
            if (++nodes > 3000) return false;
            if (index == cards.Length) return hands.All(pair => pair.Value.Count == observation.HandCounts[pair.Key]);
            var card = cards[index];
            foreach (var seat in opponents.OrderBy(_ => random.Next()))
            {
                if (hands[seat].Count >= observation.HandCounts[seat] || !Allowed(card, seat)) continue;
                hands[seat].Add(card);
                if (Assign(index + 1)) return true;
                hands[seat].RemoveAt(hands[seat].Count - 1);
            }
            return false;
        }
        if (!Assign(0)) return null;
        var players = observation.HandCounts.Keys.Select(seat =>
        {
            var player = new GamePlayer(Guid.NewGuid(), "Simulation", seat);
            foreach (var card in seat == observation.Seat ? observation.Hand : hands[seat]) player.AddCard(card);
            return player;
        });
        var game = new GameState(players, observation.Seat, [])
        {
            Phase = GamePhase.Playing, Contract = observation.Contract, ContractOwnerSeat = observation.ContractOwner,
            CurrentPlayerSeat = observation.Seat
        };
        foreach (var trick in observation.CompletedTricks)
        {
            game.CurrentTrick = trick;
            game.ArchiveCurrentTrick(trick);
        }
        if (observation.CurrentTrick is { } active)
        {
            game.CurrentTrick = new Trick(active.LeaderSeat);
            foreach (var play in active.Plays) game.CurrentTrick.AddPlay(play);
        }
        foreach (var claim in observation.Announcements) game.RecordAnnouncement(claim);
        return game;
    }

    private static double Evaluate(GameState game, PlayerSeat seat)
    {
        var contract = game.Contract!.Value;
        var own = 0;
        var other = 0;
        var wonTricks = 0;
        foreach (var trick in game.CompletedTricks)
        {
            var winner = CardRules.GetWinningPlay(trick, contract).Seat;
            var points = trick.Plays.Sum(play => CardPointValues.GetPoints(play.Card, contract));
            if (winner.GetTeam() == seat.GetTeam()) { own += points; wonTricks++; }
            else other += points;
        }
        if (CardRules.GetWinningPlay(game.CompletedTricks[^1], contract).Seat.GetTeam() == seat.GetTeam()) own += 10;
        else other += 10;
        foreach (var bonus in AnnouncementService.ResolveScoringBonuses(contract, game.AnnouncementClaims.ToArray(), []))
        {
            if (bonus.AwardedToSeat.GetTeam() == seat.GetTeam()) own += bonus.Points;
            else other += bonus.Points;
        }
        return own - other + (own > other ? 70 : own < other ? -70 : 0) +
            (wonTricks == 8 ? 90 : wonTricks == 0 ? -90 : 0);
    }

    // Hard bots score a finished simulation the way the deal is really scored: the calling team keeps its
    // points only with more than the defenders, otherwise everything goes to the defenders ("вътре").
    private static double EvaluateContract(GameState game, PlayerSeat seat)
    {
        var contract = game.Contract!.Value;
        var callers = game.ContractOwnerSeat!.Value.GetTeam();
        var points = new Dictionary<TeamId, int> { [TeamId.NorthSouth] = 0, [TeamId.WestEast] = 0 };
        var tricks = new Dictionary<TeamId, int> { [TeamId.NorthSouth] = 0, [TeamId.WestEast] = 0 };
        foreach (var trick in game.CompletedTricks)
        {
            var team = CardRules.GetWinningPlay(trick, contract).Seat.GetTeam();
            points[team] += trick.Plays.Sum(play => CardPointValues.GetPoints(play.Card, contract));
            tricks[team]++;
        }
        points[CardRules.GetWinningPlay(game.CompletedTricks[^1], contract).Seat.GetTeam()] += 10;
        foreach (var bonus in AnnouncementService.ResolveScoringBonuses(contract, game.AnnouncementClaims.ToArray(), []))
            points[bonus.AwardedToSeat.GetTeam()] += bonus.Points;
        var defenders = callers == TeamId.NorthSouth ? TeamId.WestEast : TeamId.NorthSouth;
        foreach (var team in new[] { callers, defenders })
            if (tricks[team] == 8) points[team] += 90;
        if (points[callers] <= points[defenders])
        {
            points[defenders] += points[callers];
            points[callers] = 0;
        }
        var own = seat.GetTeam();
        return points[own] - points[own == callers ? defenders : callers];
    }

    private static Card Policy(GameState state, IReadOnlyList<Card> legal) =>
        PolicyForVisibleCards(new BotObservation(state.CurrentPlayerSeat, state.GetPlayer(state.CurrentPlayerSeat).Hand,
            new Dictionary<PlayerSeat, int>(), state.Contract!.Value, state.ContractOwnerSeat!.Value,
            state.CurrentTrick, state.CompletedTricks, []), legal);

    private static Card PolicyForVisibleCards(BotObservation view, IReadOnlyList<Card> legal)
    {
        var contract = view.Contract;
        var played = view.CompletedTricks.SelectMany(trick => trick.Plays)
            .Concat(view.CurrentTrick?.Plays ?? []).Select(play => play.Card).ToHashSet();
        var unseen = Deck.Except(view.Hand).Except(played).ToArray();
        var trick = view.CurrentTrick;
        double Cost(Card card) => CardPointValues.GetPoints(card, contract) + CardRules.GetStrength(card, contract) * .15;
        if (trick is null || trick.Plays.Count == 0)
        {
            var trump = CardRules.GetTrumpSuit(contract);
            return legal.OrderByDescending(card =>
            {
                var higher = unseen.Count(other => other.Suit == card.Suit && CardRules.GetStrength(other, contract) > CardRules.GetStrength(card, contract));
                var length = view.Hand.Count(other => other.Suit == card.Suit);
                var drawingTrump = card.Suit == trump && view.ContractOwner.GetTeam() == view.Seat.GetTeam();
                return (higher == 0 ? 35 + Cost(card) : -Cost(card) * .35) + length +
                    (drawingTrump && length >= 2 ? 10 : 0);
            }).First();
        }
        var winning = CardRules.GetWinningPlay(trick, contract);
        var lead = trick.LeadSuit!.Value;
        var partnerWins = winning.Seat.GetTeam() == view.Seat.GetTeam();
        var canBeat = legal.Where(card => CardRules.Beats(card, winning.Card, lead, contract)).ToArray();
        if (!partnerWins && canBeat.Length > 0)
            return canBeat.OrderBy(Cost).First();
        if (partnerWins && (trick.Plays.Count == 3 ||
            !unseen.Any(card => CardRules.Beats(card, winning.Card, lead, contract))))
            return legal.OrderByDescending(Cost).First();
        return legal.OrderBy(Cost).First();
    }
}
