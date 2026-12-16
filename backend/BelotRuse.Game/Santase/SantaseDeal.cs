using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

/// <summary>
/// One deal of Santase between seats 0 and 1, as signed off in docs/rules-santase.md.
/// Holds every hidden card, so only the server (and bots' sampled copies) may see it whole; players see <see cref="Observe"/>.
/// </summary>
public sealed class SantaseDeal
{
    public const int Target = 66;
    public const int LastTrickBonus = 10;

    private readonly List<Card>[] _hands = [[], []];
    // Drawn from the front; while it lasts, the last card is the trump turned face up.
    private readonly List<Card> _talon = [];
    private readonly List<SantaseTrick> _tricks = [];
    private readonly List<SantaseMarriage> _marriages = [];
    // Cards both players know to be in a hand: a marriage partner, the face-up trump taken by a swap or by the last draw.
    private readonly List<(int Seat, Card Card)> _revealed = [];
    private readonly int[] _trickPoints = new int[2];
    private readonly int[] _tricksWon = new int[2];
    private readonly int[] _marriagePoints = new int[2];

    public int Dealer { get; }
    public Suit Trump { get; }
    /// <summary>The player who leads the current trick.</summary>
    public int Leader { get; private set; }
    public Card? LedCard { get; private set; }
    /// <summary>Set after a marriage is announced: the leader must now lead its king or queen (or declare 66).</summary>
    public Suit? AnnouncedMarriage { get; private set; }
    public int? ClosedBy { get; private set; }
    public SantaseDealResult? Result { get; private set; }

    public int ToAct => LedCard is null ? Leader : 1 - Leader;
    public int TalonCount => _talon.Count;
    /// <summary>The trump card under the talon (face down once the talon is closed), or null once it has been drawn.</summary>
    public Card? TrumpCard => _talon.Count > 0 ? _talon[^1] : null;
    /// <summary>Closed or run out: follow suit, take the trick if you can, otherwise trump if you can.</summary>
    public bool IsStrict => ClosedBy is not null || _talon.Count == 0;
    public bool IsOver => Result is not null;
    public IReadOnlyList<SantaseTrick> Tricks => _tricks;
    public IReadOnlyList<SantaseMarriage> Marriages => _marriages;

    public IReadOnlyList<Card> Hand(int seat) => _hands[seat];
    public int TrickPoints(int seat) => _trickPoints[seat];
    public int TricksWon(int seat) => _tricksWon[seat];
    public int MarriagePoints(int seat) => _marriagePoints[seat];

    /// <summary>Points toward 66: taken cards plus marriages, which count only once the player has won a trick.</summary>
    public int Points(int seat) => _trickPoints[seat] + (_tricksWon[seat] > 0 ? _marriagePoints[seat] : 0);

    public SantaseDeal(int dealer) : this(dealer, SantaseCards.Shuffled()) { }

    /// <summary>A fixed deck, for tests and duplicate bot matches. Dealt 3 / 3, trump, 3 / 3, starting with the non-dealer.</summary>
    internal SantaseDeal(int dealer, IReadOnlyList<Card> deck)
    {
        ValidateSeat(dealer);
        ArgumentNullException.ThrowIfNull(deck);
        if (deck.Count != SantaseCards.DeckSize || deck.Distinct().Count() != SantaseCards.DeckSize || !deck.All(SantaseCards.IsSantaseCard))
            throw new ArgumentException("A Santase deck has the 24 cards from 9 to ace.", nameof(deck));

        Dealer = dealer;
        var first = 1 - dealer;
        _hands[first].AddRange(deck.Take(3));
        _hands[dealer].AddRange(deck.Skip(3).Take(3));
        var trump = deck[6];
        _hands[first].AddRange(deck.Skip(7).Take(3));
        _hands[dealer].AddRange(deck.Skip(10).Take(3));
        _talon.AddRange(deck.Skip(13));
        _talon.Add(trump);
        Trump = trump.Suit;
        Leader = first;
    }

    private SantaseDeal(SantaseDeal other)
    {
        Dealer = other.Dealer;
        Trump = other.Trump;
        Leader = other.Leader;
        LedCard = other.LedCard;
        AnnouncedMarriage = other.AnnouncedMarriage;
        ClosedBy = other.ClosedBy;
        Result = other.Result;
        for (var seat = 0; seat < 2; seat++)
        {
            _hands[seat].AddRange(other._hands[seat]);
            _trickPoints[seat] = other._trickPoints[seat];
            _tricksWon[seat] = other._tricksWon[seat];
            _marriagePoints[seat] = other._marriagePoints[seat];
        }
        _talon.AddRange(other._talon);
        _tricks.AddRange(other._tricks);
        _marriages.AddRange(other._marriages);
        _revealed.AddRange(other._revealed);
    }

    private SantaseDeal(Suit trump, int leader)
    {
        Trump = trump;
        Leader = leader;
    }

    internal SantaseDeal Clone() => new(this);

    /// <summary>
    /// A full deal rebuilt from one player's view plus a guess at the hidden cards, for bots to play forward.
    /// <paramref name="hiddenTalon"/> is the face-down part of the talon, top first.
    /// </summary>
    internal static SantaseDeal Sample(SantaseObservation view, IEnumerable<Card> opponentHand, IEnumerable<Card> hiddenTalon)
    {
        var deal = new SantaseDeal(view.Trump, view.Leader)
        {
            LedCard = view.LedCard,
            AnnouncedMarriage = view.AnnouncedMarriage,
            ClosedBy = view.ClosedBy
        };
        deal._hands[view.Seat].AddRange(view.Hand);
        deal._hands[1 - view.Seat].AddRange(opponentHand);
        deal._talon.AddRange(hiddenTalon);
        if (view.TrumpCard is { } trumpCard) deal._talon.Add(trumpCard);
        for (var seat = 0; seat < 2; seat++)
        {
            deal._trickPoints[seat] = view.TrickPoints[seat];
            deal._tricksWon[seat] = view.TricksWon[seat];
            deal._marriagePoints[seat] = view.MarriagePoints[seat];
        }
        return deal;
    }

    public IReadOnlyList<SantaseAction> LegalActions()
    {
        var actions = new List<SantaseAction>();
        AddLegalActions(actions);
        return actions;
    }

    internal void AddLegalActions(List<SantaseAction> actions)
    {
        if (Result is not null) return;
        var seat = ToAct;
        var hand = _hands[seat];

        if (LedCard is { } led)
        {
            foreach (var card in LegalFollows(hand, led)) actions.Add(SantaseAction.Play(card));
            return;
        }

        if (AnnouncedMarriage is { } marriage)
        {
            foreach (var card in hand)
                if (card.Suit == marriage && card.Rank is Rank.King or Rank.Queen) actions.Add(SantaseAction.Play(card));
            if (_tricksWon[seat] > 0) actions.Add(SantaseAction.Declare);
            return;
        }

        foreach (var card in hand) actions.Add(SantaseAction.Play(card));
        foreach (var suit in MarriageSuits(hand)) actions.Add(SantaseAction.Marriage(suit));
        if (CanSwapNine(seat)) actions.Add(SantaseAction.SwapNine);
        if (ClosedBy is null && _talon.Count >= 3) actions.Add(SantaseAction.Close);
        if (_tricksWon[seat] > 0) actions.Add(SantaseAction.Declare);
    }

    /// <summary>Suits in which the hand holds both king and queen.</summary>
    public static IEnumerable<Suit> MarriageSuits(IReadOnlyList<Card> hand)
    {
        foreach (var suit in Enum.GetValues<Suit>())
        {
            bool king = false, queen = false;
            foreach (var card in hand)
            {
                if (card.Suit != suit) continue;
                if (card.Rank == Rank.King) king = true;
                else if (card.Rank == Rank.Queen) queen = true;
            }
            if (king && queen) yield return suit;
        }
    }

    private List<Card> LegalFollows(List<Card> hand, Card led)
    {
        if (!IsStrict) return [.. hand];
        var sameSuit = hand.Where(card => card.Suit == led.Suit).ToList();
        if (sameSuit.Count > 0)
        {
            var higher = sameSuit.Where(card => SantaseCards.Strength(card.Rank) > SantaseCards.Strength(led.Rank)).ToList();
            return higher.Count > 0 ? higher : sameSuit;
        }
        var trumps = hand.Where(card => card.Suit == Trump).ToList();
        return trumps.Count > 0 ? trumps : [.. hand];
    }

    private bool CanSwapNine(int seat) =>
        ClosedBy is null && _talon.Count > 2 && _tricksWon[seat] > 0 && _hands[seat].Contains(new Card(Trump, Rank.Nine));

    /// <summary>Applies the acting player's action; throws if it is not legal now.</summary>
    public void Apply(SantaseAction action)
    {
        ArgumentNullException.ThrowIfNull(action);
        if (Result is not null) throw new InvalidOperationException("Раздаването е приключило.");
        var legal = LegalActions();
        if (!legal.Contains(action)) throw new InvalidOperationException("Този ход не е позволен сега.");
        ApplyLegal(action);
    }

    /// <summary>Applies an action already known to be legal (bots' simulations).</summary>
    internal void ApplyLegal(SantaseAction action)
    {
        var seat = ToAct;
        switch (action.Kind)
        {
            case SantaseActionKind.Play:
                PlayCard(seat, action.Card!);
                break;
            case SantaseActionKind.Marriage:
                var suit = action.Suit!.Value;
                var points = suit == Trump ? 40 : 20;
                _marriages.Add(new SantaseMarriage(seat, suit, points));
                _marriagePoints[seat] += points;
                AnnouncedMarriage = suit;
                _revealed.Add((seat, new Card(suit, Rank.King)));
                _revealed.Add((seat, new Card(suit, Rank.Queen)));
                break;
            case SantaseActionKind.SwapNine:
                var nine = new Card(Trump, Rank.Nine);
                var faceUp = _talon[^1];
                _hands[seat].Remove(nine);
                _hands[seat].Add(faceUp);
                _talon[^1] = nine;
                _revealed.Add((seat, faceUp));
                break;
            case SantaseActionKind.Close:
                ClosedBy = seat;
                break;
            case SantaseActionKind.Declare:
                Declare(seat);
                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(action));
        }
    }

    private void PlayCard(int seat, Card card)
    {
        _hands[seat].Remove(card);
        if (LedCard is not { } led)
        {
            AnnouncedMarriage = null;
            LedCard = card;
            return;
        }

        var leader = Leader;
        var winner = SantaseCards.Beats(card, led, Trump) ? seat : leader;
        _trickPoints[winner] += SantaseCards.Points(led) + SantaseCards.Points(card);
        _tricksWon[winner]++;
        _tricks.Add(new SantaseTrick(leader, led, card, winner));
        LedCard = null;
        Leader = winner;

        if (ClosedBy is null && _talon.Count > 0)
        {
            var loser = 1 - winner;
            _hands[winner].Add(_talon[0]);
            _hands[loser].Add(_talon[1]);
            if (_talon.Count == 2) _revealed.Add((loser, _talon[1]));
            _talon.RemoveRange(0, 2);
        }

        if (_hands[0].Count == 0 && _hands[1].Count == 0)
        {
            if (ClosedBy is null) _trickPoints[winner] += LastTrickBonus;
            OutOfCards(winner);
        }
    }

    private void Declare(int seat)
    {
        var other = 1 - seat;
        if (Points(seat) < Target) End(other, 3, SantaseDealEnd.WrongDeclaration);
        else if (ClosedBy == other) End(seat, 3, SantaseDealEnd.Declared);
        else End(seat, ScoreAgainst(other), SantaseDealEnd.Declared);
    }

    private void OutOfCards(int lastTrickWinner)
    {
        if (ClosedBy is { } closer)
        {
            if (Points(closer) >= Target) End(closer, ScoreAgainst(1 - closer), SantaseDealEnd.ClosedOut);
            else End(1 - closer, 3, SantaseDealEnd.ClosedOut);
        }
        else End(lastTrickWinner, ScoreAgainst(1 - lastTrickWinner), SantaseDealEnd.LastTrick);
    }

    /// <summary>1 if the loser has 33 or more, 2 if under 33, 3 if they took no trick.</summary>
    private int ScoreAgainst(int loser) => _tricksWon[loser] == 0 ? 3 : Points(loser) < 33 ? 2 : 1;

    private void End(int winner, int gamePoints, SantaseDealEnd reason)
    {
        LedCard = null;
        AnnouncedMarriage = null;
        Result = new SantaseDealResult(winner, gamePoints, reason, [Points(0), Points(1)]);
    }

    /// <summary>What <paramref name="seat"/> may know: their hand, public cards and history, nothing hidden.</summary>
    public SantaseObservation Observe(int seat)
    {
        ValidateSeat(seat);
        var opponent = 1 - seat;
        var played = new List<Card>(_tricks.Count * 2);
        foreach (var trick in _tricks)
        {
            played.Add(trick.Lead);
            played.Add(trick.Follow);
        }
        var known = new List<Card>();
        foreach (var (owner, card) in _revealed)
            if (owner == opponent && _hands[opponent].Contains(card) && !known.Contains(card)) known.Add(card);

        return new SantaseObservation(seat, [.. _hands[seat]], Trump, TrumpCard, _talon.Count, ClosedBy,
            Leader, LedCard, AnnouncedMarriage, played, known, _hands[opponent].Count,
            [.. _trickPoints], [.. _tricksWon], [.. _marriagePoints],
            Result is null && ToAct == seat ? LegalActions() : []);
    }

    private static void ValidateSeat(int seat)
    {
        if (seat is not (0 or 1)) throw new ArgumentOutOfRangeException(nameof(seat), "Santase has seats 0 and 1.");
    }
}
