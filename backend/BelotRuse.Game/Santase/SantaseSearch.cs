using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

/// <summary>
/// Exact alpha-beta search of a strict-play position (talon closed or gone), where nothing more is drawn.
/// Values are game points from one seat's view (+ won, − lost) with a tiny tie-break on the points difference.
/// Leaders declare as soon as they reach 66 and always announce marriages: neither can be worse.
/// </summary>
internal sealed class SantaseSearch
{
    private readonly List<Card>[] _hands;
    private readonly int[] _trickPoints = new int[2];
    private readonly int[] _tricksWon = new int[2];
    private readonly int[] _marriagePoints = new int[2];
    private readonly int _closedBy;
    private readonly Suit _trump;
    private readonly int _root;
    private int _nodes;
    private readonly int _limit;

    private sealed class Aborted : Exception;

    private SantaseSearch(SantaseDeal deal, int root, int limit)
    {
        _hands = [[.. deal.Hand(0)], [.. deal.Hand(1)]];
        for (var seat = 0; seat < 2; seat++)
        {
            _trickPoints[seat] = deal.TrickPoints(seat);
            _tricksWon[seat] = deal.TricksWon(seat);
            _marriagePoints[seat] = deal.MarriagePoints(seat);
        }
        _closedBy = deal.ClosedBy ?? -1;
        _trump = deal.Trump;
        _root = root;
        _limit = limit;
    }

    /// <summary>The value of a strict position for <paramref name="root"/>, or null if it needs more than the node budget.</summary>
    public static double? Evaluate(SantaseDeal deal, int root, ref int budget)
    {
        if (deal.Result is { } result) return Outcome(result, root);
        if (!deal.IsStrict) throw new InvalidOperationException("Only strict positions can be searched.");
        var search = new SantaseSearch(deal, root, budget);
        try
        {
            return deal.LedCard is { } led
                ? search.Follow(deal.Leader, led, double.NegativeInfinity, double.PositiveInfinity)
                : search.Lead(deal.Leader, deal.AnnouncedMarriage, double.NegativeInfinity, double.PositiveInfinity);
        }
        catch (Aborted)
        {
            return null;
        }
        finally
        {
            budget -= search._nodes;
        }
    }

    public static double Outcome(SantaseDealResult result, int root) =>
        (result.Winner == root ? result.GamePoints : -result.GamePoints)
        + (result.Points[root] - result.Points[1 - root]) * 1e-3;

    private int Points(int seat) => _trickPoints[seat] + (_tricksWon[seat] > 0 ? _marriagePoints[seat] : 0);

    private int ScoreAgainst(int loser) => _tricksWon[loser] == 0 ? 3 : Points(loser) < 33 ? 2 : 1;

    private double Signed(int winner, int gamePoints) =>
        (winner == _root ? gamePoints : -gamePoints) + (Points(_root) - Points(1 - _root)) * 1e-3;

    private double Declared(int seat) =>
        _closedBy == 1 - seat ? Signed(seat, 3) : Signed(seat, ScoreAgainst(1 - seat));

    private double OutOfCards(int lastWinner)
    {
        if (_closedBy < 0) return Signed(lastWinner, ScoreAgainst(1 - lastWinner));
        return Points(_closedBy) >= SantaseDeal.Target
            ? Signed(_closedBy, ScoreAgainst(1 - _closedBy))
            : Signed(1 - _closedBy, 3);
    }

    private double Lead(int leader, Suit? marriage, double alpha, double beta)
    {
        if (++_nodes > _limit) throw new Aborted();
        if (_tricksWon[leader] > 0 && Points(leader) >= SantaseDeal.Target) return Declared(leader);

        var hand = _hands[leader];
        var maximizing = leader == _root;
        var best = maximizing ? double.NegativeInfinity : double.PositiveInfinity;
        for (var index = 0; index < hand.Count; index++)
        {
            var card = hand[index];
            if (marriage is { } pending && !(card.Suit == pending && card.Rank is Rank.King or Rank.Queen)) continue;

            var announced = 0;
            if (marriage is null && card.Rank is Rank.King or Rank.Queen &&
                hand.Contains(new Card(card.Suit, card.Rank == Rank.King ? Rank.Queen : Rank.King)))
                announced = card.Suit == _trump ? 40 : 20;
            _marriagePoints[leader] += announced;

            double value;
            if (announced > 0 && _tricksWon[leader] > 0 && Points(leader) >= SantaseDeal.Target)
                value = Declared(leader);
            else
            {
                hand.RemoveAt(index);
                value = Follow(leader, card, alpha, beta);
                hand.Insert(index, card);
            }
            _marriagePoints[leader] -= announced;

            if (maximizing)
            {
                if (value > best) best = value;
                if (best > alpha) alpha = best;
            }
            else
            {
                if (value < best) best = value;
                if (best < beta) beta = best;
            }
            if (alpha >= beta) break;
        }
        return best;
    }

    private double Follow(int leader, Card led, double alpha, double beta)
    {
        if (++_nodes > _limit) throw new Aborted();
        var follower = 1 - leader;
        var hand = _hands[follower];
        var maximizing = follower == _root;
        var best = maximizing ? double.NegativeInfinity : double.PositiveInfinity;

        // Strict play: follow suit and take the trick if possible; otherwise trump if possible.
        bool hasSuit = false, hasHigher = false, hasTrump = false;
        foreach (var card in hand)
        {
            if (card.Suit == led.Suit)
            {
                hasSuit = true;
                if (SantaseCards.Strength(card.Rank) > SantaseCards.Strength(led.Rank)) hasHigher = true;
            }
            else if (card.Suit == _trump) hasTrump = true;
        }

        for (var index = 0; index < hand.Count; index++)
        {
            var card = hand[index];
            if (hasSuit)
            {
                if (card.Suit != led.Suit) continue;
                if (hasHigher && SantaseCards.Strength(card.Rank) <= SantaseCards.Strength(led.Rank)) continue;
            }
            else if (hasTrump && card.Suit != _trump) continue;

            var winner = SantaseCards.Beats(card, led, _trump) ? follower : leader;
            var points = SantaseCards.Points(led) + SantaseCards.Points(card);
            hand.RemoveAt(index);
            _trickPoints[winner] += points;
            _tricksWon[winner]++;

            double value;
            if (_hands[0].Count == 0 && _hands[1].Count == 0)
            {
                var bonus = _closedBy < 0 ? SantaseDeal.LastTrickBonus : 0;
                _trickPoints[winner] += bonus;
                value = OutOfCards(winner);
                _trickPoints[winner] -= bonus;
            }
            else value = Lead(winner, null, alpha, beta);

            _tricksWon[winner]--;
            _trickPoints[winner] -= points;
            hand.Insert(index, card);

            if (maximizing)
            {
                if (value > best) best = value;
                if (best > alpha) alpha = best;
            }
            else
            {
                if (value < best) best = value;
                if (best < beta) beta = best;
            }
            if (alpha >= beta) break;
        }
        return best;
    }
}
