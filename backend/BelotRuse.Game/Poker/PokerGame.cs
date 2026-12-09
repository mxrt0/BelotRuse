using System.Security.Cryptography;

namespace BelotRuse.Game.Poker;

public sealed class PokerPlayer(int seat, int chips)
{
    public int Seat { get; } = seat;
    public int Chips { get; internal set; } = chips;
    public int RoundBet { get; internal set; }
    public int Contribution { get; internal set; }
    public bool Folded { get; internal set; }
    public bool InHand { get; internal set; }
    public List<PokerCard> Cards { get; } = [];
    public string LastAction { get; internal set; } = "";
    public int Won { get; internal set; }
    public string? HandName { get; internal set; }
    public IReadOnlyList<PokerCard> BestHand { get; internal set; } = [];
    public IReadOnlyList<PokerCard> CombinationCards { get; internal set; } = [];
}

public sealed record PokerPotResult(int Amount, IReadOnlyList<int> WinnerSeats);

// Holdem posts a small and a big blind; Ante has every player pay the same entry bet instead.
// Both keep the stake in SmallBlind, so doubling and bet sizes work the same way.
public enum PokerVariant { Holdem, Ante }

public sealed class PokerGame
{
    private readonly Queue<PokerCard> _deck = new();
    private readonly HashSet<int> _pending = [];
    private readonly Dictionary<int, int> _lastActedAt = [];
    public List<PokerPlayer> Players { get; }
    public List<PokerCard> Board { get; } = [];
    public string Phase { get; private set; } = "Waiting";
    public int DealerSeat { get; private set; } = -1;
    public int BigBlindSeat { get; private set; } = -1;
    public int? ActorSeat { get; private set; }
    public int SmallBlind { get; private set; }
    public int BigBlind => SmallBlind * 2;
    public int CurrentBet { get; private set; }
    public int MinimumRaise { get; private set; }
    public int HandNumber { get; private set; }
    public int Pot => Players.Sum(player => player.Contribution);
    public int AwardedPot { get; private set; }
    public bool Showdown { get; private set; }
    public List<PokerPotResult> PotResults { get; } = [];
    public bool IsBetting => Phase is "Preflop" or "Flop" or "Turn" or "River";
    public PokerVariant Variant { get; }

    public PokerGame(IEnumerable<int> seats, int startingChips, int smallBlind, PokerVariant variant = PokerVariant.Holdem)
    {
        if (!Enum.IsDefined(variant)) throw new ArgumentOutOfRangeException(nameof(variant));
        Variant = variant;
        var occupied = seats.Order().ToArray();
        if (occupied.Length is < 2 or > 6 || occupied.Distinct().Count() != occupied.Length ||
            occupied.Any(seat => seat is < 0 or > 5))
            throw new ArgumentException("Poker requires two to six unique seats.", nameof(seats));
        if (startingChips is < 100 or > 1_000_000 || smallBlind < 1 || smallBlind > startingChips / 4)
            throw new ArgumentOutOfRangeException(nameof(startingChips));
        Players = occupied.Select(seat => new PokerPlayer(seat, startingChips)).ToList();
        SmallBlind = smallBlind;
    }

    public void StartHand(IReadOnlyList<PokerCard>? orderedDeck = null, int? smallBlind = null)
    {
        if (IsBetting) throw new InvalidOperationException("The hand is not over yet.");
        var funded = Players.Where(player => player.Chips > 0).ToArray();
        if (funded.Length < 2) throw new InvalidOperationException("The game is over.");
        if (smallBlind is < 1 or > int.MaxValue / 2)
            throw new ArgumentOutOfRangeException(nameof(smallBlind));
        var cards = orderedDeck?.ToArray() ??
            Enumerable.Range(0, 4).SelectMany(suit => Enumerable.Range(2, 13).Select(rank => new PokerCard(rank, suit))).ToArray();
        if (cards.Length != 52 || cards.Distinct().Count() != 52 ||
            cards.Any(card => card.Rank is < 2 or > 14 || card.Suit is < 0 or > 3))
            throw new ArgumentException("Expected a complete poker deck.", nameof(orderedDeck));
        if (orderedDeck is null)
            for (var index = cards.Length - 1; index > 0; index--)
            {
                var other = RandomNumberGenerator.GetInt32(index + 1);
                (cards[index], cards[other]) = (cards[other], cards[index]);
            }
        SmallBlind = smallBlind ?? SmallBlind;
        _deck.Clear();
        foreach (var card in cards) _deck.Enqueue(card);
        Board.Clear();
        _lastActedAt.Clear();
        _pending.Clear();
        AwardedPot = 0;
        PotResults.Clear();
        Showdown = false;
        HandNumber++;
        foreach (var player in Players)
        {
            player.InHand = player.Chips > 0;
            player.Folded = false;
            player.RoundBet = player.Contribution = player.Won = 0;
            player.Cards.Clear();
            player.LastAction = "";
            player.HandName = null;
            player.BestHand = [];
            player.CombinationCards = [];
        }
        // The next surviving player due for the big blind anchors the new hand.
        // Use the occupied seat before the small blind as the effective button.
        // With antes the button simply moves one funded seat to the left.
        if (Variant == PokerVariant.Ante || BigBlindSeat < 0) DealerSeat = NextSeat(DealerSeat, player => player.InHand);
        else
        {
            var nextBig = NextSeat(BigBlindSeat, player => player.InHand);
            var nextSmall = PreviousSeat(nextBig, player => player.InHand);
            DealerSeat = funded.Length == 2 ? nextSmall : PreviousSeat(nextSmall, player => player.InHand);
        }
        for (var round = 0; round < 2; round++)
        {
            var seat = DealerSeat;
            for (var index = 0; index < funded.Length; index++)
            {
                seat = NextSeat(seat, player => player.InHand);
                Player(seat).Cards.Add(_deck.Dequeue());
            }
        }
        Phase = "Preflop";
        var opensAfter = Variant == PokerVariant.Ante ? PostAntes() : PostBlinds(funded.Length);
        foreach (var player in Players.Where(CanAct)) _pending.Add(player.Seat);
        ContinueAfter(opensAfter);
    }

    // Returns the seat the first preflop action follows: the big blind.
    private int PostBlinds(int fundedCount)
    {
        var small = fundedCount == 2 ? DealerSeat : NextSeat(DealerSeat, player => player.InHand);
        var big = NextSeat(small, player => player.InHand);
        BigBlindSeat = big;
        Pay(Player(small), Math.Min(SmallBlind, Player(small).Chips));
        Player(small).LastAction = "Small blind";
        Pay(Player(big), Math.Min(BigBlind, Player(big).Chips));
        Player(big).LastAction = "Big blind";
        CurrentBet = MinimumRaise = BigBlind;
        return big;
    }

    // Everyone pays the same ante straight into the pot. It is dead money, not a bet to match,
    // so preflop opens unbet and the player left of the button acts first.
    private int PostAntes()
    {
        foreach (var player in Players.Where(player => player.InHand))
        {
            Pay(player, Math.Min(SmallBlind, player.Chips));
            player.RoundBet = 0;
            player.LastAction = "Ante";
        }
        CurrentBet = 0;
        MinimumRaise = BigBlind;
        return DealerSeat;
    }

    public PokerPlayer Player(int seat) => Players.Single(player => player.Seat == seat);
    public void RemoveDepartedPlayers(IEnumerable<int> seats)
    {
        if (IsBetting) throw new InvalidOperationException("The hand is not over yet.");
        foreach (var seat in seats) Player(seat).Chips = 0;
        if (Players.Count(player => player.Chips > 0) < 2) Phase = "Complete";
    }
    private static bool CanAct(PokerPlayer player) => player.InHand && !player.Folded && player.Chips > 0;
    public int ToCall(int seat) => Math.Min(Player(seat).Chips, Math.Max(0, CurrentBet - Player(seat).RoundBet));
    public bool CanRaise(int seat) => IsBetting && ActorSeat == seat &&
        Player(seat).RoundBet + Player(seat).Chips > CurrentBet &&
        Players.Any(player => player.Seat != seat && CanAct(player)) &&
        (!_lastActedAt.TryGetValue(seat, out var lastBet) || lastBet == 0 ||
            CurrentBet - lastBet >= MinimumRaise);
    public int MinimumRaiseTo => CurrentBet == 0 ? BigBlind : CurrentBet + MinimumRaise;

    public void Act(int seat, string action, int amount = 0)
    {
        if (!IsBetting || ActorSeat != seat || !_pending.Contains(seat))
            throw new InvalidOperationException("It is not your turn.");
        var player = Player(seat);
        var owed = Math.Max(0, CurrentBet - player.RoundBet);
        switch (action)
        {
            case "Fold":
                player.Folded = true;
                player.LastAction = "Fold";
                break;
            case "Check":
                if (owed != 0) throw new InvalidOperationException("You must call or fold.");
                player.LastAction = "Check";
                break;
            case "Call":
                if (owed == 0) throw new InvalidOperationException("You can check.");
                Pay(player, Math.Min(owed, player.Chips));
                player.LastAction = player.Chips == 0 ? "All-in" : "Call";
                break;
            case "Raise":
                var maximum = player.RoundBet + player.Chips;
                if (!CanRaise(seat) || amount <= CurrentBet || amount > maximum ||
                    (amount < MinimumRaiseTo && amount != maximum))
                    throw new InvalidOperationException("Invalid raise.");
                var opening = CurrentBet == 0;
                var increase = amount - CurrentBet;
                Pay(player, amount - player.RoundBet);
                if (increase >= MinimumRaise) MinimumRaise = increase;
                CurrentBet = amount;
                _pending.Clear();
                foreach (var other in Players.Where(CanAct).Where(other => other.Seat != seat))
                    _pending.Add(other.Seat);
                player.LastAction = player.Chips == 0 ? "All-in" : opening ? "Bet" : "Raise";
                break;
            default:
                throw new ArgumentException("Invalid action.", nameof(action));
        }
        _lastActedAt[seat] = CurrentBet;
        _pending.Remove(seat);
        ContinueAfter(seat);
    }

    public void FoldLeavingPlayer(int seat)
    {
        var player = Player(seat);
        if (!IsBetting || !CanAct(player)) return;
        if (ActorSeat == seat) { Act(seat, "Fold"); return; }
        player.Folded = true;
        player.LastAction = "Fold";
        _pending.Remove(seat);
        ContinueAfter(ActorSeat is { } actor ? PreviousSeat(actor) : seat);
    }

    private void ContinueAfter(int seat)
    {
        while (true)
        {
            var remaining = Players.Where(player => player.InHand && !player.Folded).ToArray();
            if (remaining.Length == 1) { Finish(remaining); return; }
            var actionable = remaining.Where(CanAct).ToArray();
            if (actionable.Length == 1)
            {
                var only = actionable[0];
                CurrentBet = remaining.Max(player => player.RoundBet);
                if (only.RoundBet < CurrentBet) _pending.Add(only.Seat);
                else _pending.Clear();
            }
            _pending.RemoveWhere(pendingSeat => !CanAct(Player(pendingSeat)));
            if (_pending.Count > 0)
            {
                ActorSeat = NextSeat(seat, player => _pending.Contains(player.Seat));
                return;
            }
            if (Phase == "River") { Finish(remaining); return; }
            _deck.Dequeue(); // Burn one card before each street.
            var count = Phase == "Preflop" ? 3 : 1;
            for (var index = 0; index < count; index++) Board.Add(_deck.Dequeue());
            Phase = Phase switch { "Preflop" => "Flop", "Flop" => "Turn", _ => "River" };
            foreach (var player in Players) player.RoundBet = 0;
            CurrentBet = 0;
            MinimumRaise = BigBlind;
            _lastActedAt.Clear();
            if (actionable.Length > 1)
                foreach (var player in actionable) _pending.Add(player.Seat);
            seat = DealerSeat;
        }
    }

    private void Finish(PokerPlayer[] remaining)
    {
        Showdown = remaining.Length > 1;
        // Return any portion of a bet that nobody matched.
        var contributions = Players.OrderByDescending(player => player.Contribution).ToArray();
        var refund = contributions[0].Contribution - contributions[1].Contribution;
        contributions[0].Contribution -= refund;
        contributions[0].Chips += refund;
        AwardedPot = Pot;
        var values = remaining.ToDictionary(player => player.Seat,
            player => Showdown ? PokerHandEvaluator.Evaluate(player.Cards.Concat(Board).ToArray()) : new PokerHandValue(0, ""));
        foreach (var player in remaining)
        {
            player.HandName = Showdown ? values[player.Seat].Name : null;
            player.BestHand = Showdown ? values[player.Seat].Cards : [];
            player.CombinationCards = Showdown ? values[player.Seat].CombinationCards : [];
        }
        var previous = 0;
        var pots = new List<(int Amount, PokerPlayer[] Eligible)>();
        foreach (var level in Players.Select(player => player.Contribution).Where(value => value > 0).Distinct().Order())
        {
            var contributors = Players.Where(player => player.Contribution >= level).ToArray();
            var amount = (level - previous) * contributors.Length;
            previous = level;
            var eligible = remaining.Where(player => player.Contribution >= level).ToArray();
            if (pots.Count > 0 && pots[^1].Eligible.SequenceEqual(eligible))
                pots[^1] = (pots[^1].Amount + amount, eligible);
            else pots.Add((amount, eligible));
        }
        foreach (var (amount, eligible) in pots)
        {
            var best = eligible.Max(player => values[player.Seat].Score);
            var winners = eligible.Where(player => values[player.Seat].Score == best)
                .OrderBy(player => (player.Seat - DealerSeat + 6) % 6 == 0 ? 6 : (player.Seat - DealerSeat + 6) % 6).ToArray();
            PotResults.Add(new PokerPotResult(amount, winners.Select(player => player.Seat).ToArray()));
            for (var index = 0; index < winners.Length; index++)
            {
                var share = amount / winners.Length + (index < amount % winners.Length ? 1 : 0);
                winners[index].Won += share;
                winners[index].Chips += share;
            }
        }
        foreach (var player in Players) player.Contribution = player.RoundBet = 0;
        _pending.Clear();
        ActorSeat = null;
        Phase = Players.Count(player => player.Chips > 0) == 1 ? "Complete" : "Results";
    }

    private static void Pay(PokerPlayer player, int amount)
    {
        player.Chips -= amount;
        player.RoundBet += amount;
        player.Contribution += amount;
    }

    private int NextSeat(int after, Func<PokerPlayer, bool> predicate) =>
        Players.Where(predicate).OrderBy(player => (player.Seat - after + 6) % 6 == 0 ? 6 : (player.Seat - after + 6) % 6).First().Seat;
    private int PreviousSeat(int seat, Func<PokerPlayer, bool>? predicate = null) =>
        Players.Where(player => predicate?.Invoke(player) ?? true)
            .OrderByDescending(player => player.Seat < seat ? player.Seat : player.Seat - 6).First().Seat;
}
