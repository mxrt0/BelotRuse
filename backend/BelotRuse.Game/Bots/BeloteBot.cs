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

    // Hard bots bid a little more carefully (All Trumps) and look further in play: more sampled layouts per card,
    // and in the last tricks each layout is played out exactly. Scoring the rollouts as made or "вътре" and simulated
    // bidding were both tried and lost to the points difference and the hand-strength rule.
    internal const int HardPlaySamples = 64;
    private const int NormalPlaySamples = 24;
    private const int EndgameCards = 5;
    private const int EndgameNodeBudget = 60_000;
    // How much the rule of thumb's own pick is favoured, in points, when the sampled values are close.
    private const double PolicyPrior = 8;

    /// <summary>
    /// Moves run under the room lock, so on a slow server a Hard bot stops sampling after this long (never with fewer
    /// layouts than Normal). Null makes decisions depend only on the seed, which tests rely on.
    /// </summary>
    internal int? HardTimeLimitMilliseconds { get; init; } = 60;
    // How often a sampled layout gives the nine to a player who followed small under their partner's jack.
    private const double NineReadChance = .7;

    public BidAction ChooseBid(IReadOnlyList<Card> hand, PlayerSeat seat, ContractType? highest,
        PlayerSeat? highestBidder, IReadOnlyList<string> actions, IReadOnlyList<string> contracts,
        BotLevel level = BotLevel.Normal)
    {
        var partnerCalled = highestBidder?.GetTeam() == seat.GetTeam();
        var margin = level == BotLevel.Easy ? EasyBidMargin : 0;
        if (highest is { } contract && level != BotLevel.Easy)
        {
            var power = BidPower(hand, contract);
            if (actions.Contains("Recontra") && power >= Threshold(contract, level) + 3) return BidAction.Recontra();
            if (actions.Contains("Contra") && power >= Threshold(contract, level) + 8) return BidAction.Contra();
        }
        if (partnerCalled || !actions.Contains("Bid")) return BidAction.Pass();
        var bid = contracts.Select(Enum.Parse<ContractType>)
            .Select(contract => (Contract: contract, Margin: BidPower(hand, contract) - Threshold(contract, level)))
            .Where(candidate => candidate.Margin >= margin)
            .OrderByDescending(candidate => candidate.Margin).ThenByDescending(candidate => candidate.Contract)
            .ToArray();
        return bid.Length > 0 ? BidAction.Bid(bid[0].Contract) : BidAction.Pass();
    }

    // Hard bots, like experienced players, want a little more before calling All Trumps.
    private static double Threshold(ContractType contract, BotLevel level) => contract switch
    {
        ContractType.AllTrump => level == BotLevel.Hard ? 19 : 18,
        ContractType.NoTrump => 15,
        _ => 18
    };

    private static double BidPower(IReadOnlyList<Card> hand, ContractType contract)
    {
        if (contract == ContractType.AllTrump) return AllTrumpPower(hand);
        double power = 0;
        var trump = CardRules.GetTrumpSuit(contract);
        foreach (var suit in Enum.GetValues<Suit>())
        {
            var ranks = hand.Where(card => card.Suit == suit).Select(card => card.Rank).ToHashSet();
            if (suit == trump)
            {
                power += ranks.Sum(rank => rank switch
                {
                    Rank.Jack => 8, Rank.Nine => 5.5, Rank.Ace => 4,
                    Rank.Ten => 2, Rank.King => 1, Rank.Queen => .5, _ => .25
                });
                if (ranks.Contains(Rank.Jack) && ranks.Contains(Rank.Nine)) power += 4;
                if (ranks.Contains(Rank.King) && ranks.Contains(Rank.Queen)) power += 2;
                if (ranks.Count >= 3) power += 3;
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

    /// <summary>
    /// All Trumps is won with jacks and the nines behind them. A bare jack takes one trick; a nine is worth
    /// something only under its own jack or with cards to wait behind; aces and tens are mostly eaten.
    /// </summary>
    private static double AllTrumpPower(IReadOnlyList<Card> hand)
    {
        double power = 0;
        var jacks = 0;
        var jackNines = 0;
        foreach (var suit in Enum.GetValues<Suit>())
        {
            var ranks = hand.Where(card => card.Suit == suit).Select(card => card.Rank).ToHashSet();
            var jack = ranks.Contains(Rank.Jack);
            var nine = ranks.Contains(Rank.Nine);
            if (jack)
            {
                jacks++;
                power += 7;
                if (ranks.Count >= 3) power += 1;
            }
            if (nine)
            {
                if (jack) { power += 6; jackNines++; }
                else power += ranks.Count >= 3 ? 3 : ranks.Count == 2 ? 1.5 : 0;
            }
            if (ranks.Contains(Rank.Ace)) power += jack && nine ? 2.5 : jack || nine ? 1.25 : .5;
            if (ranks.Contains(Rank.Ten)) power += jack && nine && ranks.Contains(Rank.Ace) ? 1.5 : .25;
            if (ranks.Contains(Rank.King) && ranks.Contains(Rank.Queen)) power += 2;
        }
        // Without a jack and its nine, or a third jack, the opponents' jacks and nines run the hand.
        if (jacks == 0) power -= 10;
        else if (jackNines == 0 && jacks < 3) power -= 4;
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
        // In the last tricks a Hard bot counts the cards: each sampled layout is played out exactly.
        var solve = hard && observation.Hand.Count <= EndgameCards;
        var budget = EndgameNodeBudget;
        var totals = new double[legalCards.Count];
        var samples = 0;
        var clock = System.Diagnostics.Stopwatch.StartNew();
        for (var trial = 0; trial < (hard ? HardPlaySamples : NormalPlaySamples); trial++)
        {
            if (trial >= NormalPlaySamples && clock.ElapsedMilliseconds > (HardTimeLimitMilliseconds ?? long.MaxValue)) break;
            var position = SamplePosition(observation, random);
            if (position is null) continue;
            samples++;
            for (var index = 0; index < legalCards.Count; index++)
            {
                var game = position.CloneForSimulation();
                _tricks.PlayCard(game, observation.Seat, legalCards[index]);
                if (solve && budget > 0 && BeloteEndgameSolver.Solve(game, observation.Seat, ref budget) is { } exact)
                {
                    totals[index] += exact;
                    continue;
                }
                while (game.Phase == GamePhase.Playing)
                {
                    var legal = _rules.GetLegalCards(game, game.CurrentPlayerSeat);
                    var card = Policy(game, legal);
                    _tricks.PlayCard(game, game.CurrentPlayerSeat, card);
                }
                totals[index] += Evaluate(game, observation.Seat);
            }
        }
        if (samples == 0) return PolicyForVisibleCards(observation, legalCards);
        // Close calls go to the experienced player's habit (keep masters, don't smear a sure trick).
        var habit = PolicyForVisibleCards(observation, legalCards);
        return legalCards.Select((card, index) => (Card: card, Value: totals[index] / samples -
            CardPointValues.GetPoints(card, observation.Contract) * .015 + (card == habit ? PolicyPrior : 0)))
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
        var nineHolders = new List<(PlayerSeat Seat, Suit Suit)>();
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
                            // A player who follows small under their partner's jack is read as keeping the nine.
                            if (winning.Card.Rank == Rank.Jack && winning.Seat == play.Seat.GetPartner() &&
                                play.Seat != observation.Seat && play.Card.Rank != Rank.Nine)
                                nineHolders.Add((play.Seat, lead));
                        }
                    }
                }
                prefix.AddPlay(play);
            }
        }
        foreach (var (holder, suit) in nineHolders)
        {
            var nine = new Card(suit, Rank.Nine);
            if (!played.Contains(nine) && !observation.Hand.Contains(nine) && !known.ContainsKey(nine) &&
                !voids.Contains((holder, suit)) && random.NextDouble() < NineReadChance)
                known[nine] = holder;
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

    private static readonly IReadOnlyDictionary<PlayerSeat, int> NoCounts = new Dictionary<PlayerSeat, int>();

    private static Card Policy(GameState state, IReadOnlyList<Card> legal) =>
        PolicyForVisibleCards(new BotObservation(state.CurrentPlayerSeat, state.GetPlayer(state.CurrentPlayerSeat).Hand,
            NoCounts, state.Contract!.Value, state.ContractOwnerSeat!.Value,
            state.CurrentTrick, state.CompletedTricks, []), legal);

    /// <summary>
    /// The rule-of-thumb player: Easy bots use it directly, and Normal and Hard bots use it to play their sampled
    /// deals to the end, so its habits are the habits the look-ahead assumes of everyone at the table.
    /// Runs thousands of times per decision, so it works on flat arrays.
    /// </summary>
    private static Card PolicyForVisibleCards(BotObservation view, IReadOnlyList<Card> legal)
    {
        var contract = view.Contract;
        var trump = CardRules.GetTrumpSuit(contract);
        var seat = view.Seat;
        var team = seat.GetTeam();
        var partner = seat.GetPartner();
        var hand = view.Hand;

        // seen[suit * 8 + rank]: played or in our hand. void[seat * 4 + suit]: that seat showed out of the suit.
        var seen = new bool[32];
        var shownOut = new bool[16];
        var ourJackPlayed = new bool[4];
        foreach (var card in hand) seen[Index(card)] = true;
        void Record(Trick past)
        {
            var lead = past.LeadSuit;
            foreach (var play in past.Plays)
            {
                seen[Index(play.Card)] = true;
                if (lead is { } led && play.Card.Suit != led) shownOut[(int)play.Seat * 4 + (int)led] = true;
                if (play.Card.Rank == Rank.Jack && play.Seat.GetTeam() == team) ourJackPlayed[(int)play.Card.Suit] = true;
            }
        }
        foreach (var past in view.CompletedTricks) Record(past);
        if (view.CurrentTrick is { } now) Record(now);

        int Points(Card card) => CardPointValues.GetPoints(card, contract);
        int Strength(Card card) => CardRules.GetStrength(card, contract);
        bool IsTrump(Card card) => contract == ContractType.AllTrump || card.Suit == trump;
        int HigherUnseen(Card card, bool[] known)
        {
            var strength = Strength(card);
            var count = 0;
            for (var rank = 0; rank < 8; rank++)
            {
                if (known[(int)card.Suit * 8 + rank]) continue;
                if (Strength(new Card(card.Suit, (Rank)rank)) > strength) count++;
            }
            return count;
        }
        int Below(Card card)
        {
            var count = 0;
            foreach (var other in hand) if (other.Suit == card.Suit && Strength(other) < Strength(card)) count++;
            return count;
        }
        int Length(Suit suit)
        {
            var count = 0;
            foreach (var other in hand) if (other.Suit == suit) count++;
            return count;
        }
        var late = hand.Count <= 2;
        // What a card is worth kept for later: a master is a sure trick; the second-best card with a guard
        // (the nine behind an unseen jack, a ten behind an ace) usually becomes one. Near the end a plain master
        // wins only if its suit is led, but a master trump in a suit contract still takes the last trick.
        double KeepValue(Card card, bool[] known)
        {
            var higher = HigherUnseen(card, known);
            var factor = late && !(trump is not null && card.Suit == trump) ? .3 : 1;
            if (higher == 0) return (Points(card) + 12) * factor;
            if (higher == 1 && Points(card) >= 10 && Below(card) >= 1) return (Points(card) * .6 + 4) * factor;
            return 0;
        }
        // The only small card guarding a second-best card: throwing it leaves that card bare.
        bool IsLastGuard(Card card, bool[] known)
        {
            foreach (var other in hand)
                if (other.Suit == card.Suit && other != card && Strength(other) > Strength(card) &&
                    Points(other) >= 10 && HigherUnseen(other, known) == 1 && Below(other) == 1) return true;
            return false;
        }
        double ThrowCost(Card card, bool[] known) => Points(card) + KeepValue(card, known) + (IsLastGuard(card, known) ? 6 : 0) +
            (trump is not null && card.Suit == trump ? 8 + Strength(card) * .2 : 0) + Strength(card) * .05;

        Card Best(IReadOnlyList<Card> cards, bool[] known, Func<Card, double, double> score, bool lowest)
        {
            var best = cards[0];
            var bestValue = double.NaN;
            foreach (var card in cards)
            {
                var value = score(card, ThrowCost(card, known));
                if (double.IsNaN(bestValue) || (lowest ? value < bestValue : value > bestValue)) { best = card; bestValue = value; }
            }
            return best;
        }

        var trick = view.CurrentTrick;
        if (trick is null || trick.Plays.Count == 0)
        {
            var callers = view.ContractOwner.GetTeam() == team;
            var left = seat.NextCounterClockwise();
            var right = partner.NextCounterClockwise();
            Card? choice = null;
            var choiceScore = double.NegativeInfinity;
            foreach (var card in legal)
            {
                var higher = HigherUnseen(card, seen);
                var length = Length(card.Suit);
                double score = higher == 0
                    ? 30 + Points(card) * .5
                    : -Points(card) * .5 - (KeepValue(card, seen) > 0 ? 15 : 0);
                score += length * .8;
                if (trump is { } trumpSuit && card.Suit == trumpSuit)
                    score += callers && length >= 2 ? 10 : -8;
                // In a trump contract, leading a suit an opponent has shown out of hands them a ruff.
                if (trump is not null && card.Suit != trump &&
                    (shownOut[(int)left * 4 + (int)card.Suit] || shownOut[(int)right * 4 + (int)card.Suit]))
                    score -= 10;
                // Our jack has gone and the nine is still out: lead small so a partner holding it takes the trick.
                if (IsTrump(card) && ourJackPlayed[(int)card.Suit] && higher > 0 && Points(card) < 10 &&
                    !seen[(int)card.Suit * 8 + (int)Rank.Nine] && !shownOut[(int)partner * 4 + (int)card.Suit])
                    score += 8;
                if (score > choiceScore) { choice = card; choiceScore = score; }
            }
            return choice!;
        }

        var winning = CardRules.GetWinningPlay(trick, contract);
        var leadSuit = trick.LeadSuit!.Value;
        var last = trick.Plays.Count == 3;
        var trickPoints = 0;
        foreach (var play in trick.Plays) trickPoints += Points(play.Card);

        bool BeatableByUnseen()
        {
            for (var index = 0; index < 32; index++)
            {
                if (seen[index]) continue;
                if (CardRules.Beats(new Card((Suit)(index / 8), (Rank)(index % 8)), winning.Card, leadSuit, contract)) return true;
            }
            return false;
        }

        if (winning.Seat.GetTeam() == team)
        {
            // Partner takes it for sure: give them points, but never a card that would win a trick of its own.
            if (last || !BeatableByUnseen())
                return Best(legal, seen, (card, _) => Points(card) - KeepValue(card, seen) - (IsLastGuard(card, seen) ? 6 : 0), lowest: false);
            return Best(legal, seen, (_, cost) => cost, lowest: true);
        }

        var beaters = new List<Card>(legal.Count);
        var ducks = new List<Card>(legal.Count);
        foreach (var card in legal)
            (CardRules.Beats(card, winning.Card, leadSuit, contract) ? beaters : ducks).Add(card);
        if (beaters.Count > 0)
        {
            if (last) return Best(beaters, seen, (_, cost) => cost, lowest: true);
            // With players still to come, win with a card nobody can top; otherwise only if the trick is worth it.
            var masters = beaters.Where(card => HigherUnseen(card, seen) == 0).ToList();
            if (masters.Count > 0) return Best(masters, seen, (_, cost) => cost, lowest: true);
            var cheapest = Best(beaters, seen, (_, cost) => cost, lowest: true);
            if (ducks.Count == 0 || trickPoints + Points(cheapest) >= 10) return cheapest;
            return Best(ducks, seen, (_, cost) => cost, lowest: true);
        }
        return Best(legal, seen, (_, cost) => cost, lowest: true);
    }

    private static int Index(Card card) => (int)card.Suit * 8 + (int)card.Rank;
}
