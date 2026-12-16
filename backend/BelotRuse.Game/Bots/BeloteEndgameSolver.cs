using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;

namespace BelotRuse.Game.Bots;

/// <summary>
/// Exact play of the last few tricks of one sampled layout, with all four hands known (alpha-beta, team against team).
/// Hard bots use it near the end of a deal, where an experienced player counts the cards and plays it out exactly.
/// The value is the same as the rollouts' (<c>BeloteBot.Evaluate</c>).
/// </summary>
internal sealed class BeloteEndgameSolver
{
    private readonly ContractType _contract;
    private readonly Suit? _trump;
    private readonly TeamId _rootTeam;
    private readonly List<Card>[] _hands = new List<Card>[4];
    private readonly int[] _points = new int[2];
    private readonly int[] _tricks = new int[2];
    private readonly Card[] _trickCards = new Card[4];
    private readonly PlayerSeat[] _trickSeats = new PlayerSeat[4];
    private int _trickCount;
    private int _depth;
    // One move buffer per search depth (at most 32 plies), so the search allocates nothing per node.
    private readonly Card[][] _moves = Enumerable.Range(0, 33).Select(_ => new Card[8]).ToArray();
    private int _nodes;
    private readonly int _limit;

    private sealed class Aborted : Exception;

    private BeloteEndgameSolver(GameState state, PlayerSeat root, int limit)
    {
        _contract = state.Contract!.Value;
        _trump = CardRules.GetTrumpSuit(_contract);
        _rootTeam = root.GetTeam();
        _limit = limit;
        foreach (var player in state.Players) _hands[(int)player.Seat] = [.. player.Hand];
        foreach (var trick in state.CompletedTricks)
        {
            var team = CardRules.GetWinningPlay(trick, _contract).Seat.GetTeam();
            _points[(int)team] += trick.Plays.Sum(play => CardPointValues.GetPoints(play.Card, _contract));
            _tricks[(int)team]++;
        }
        foreach (var bonus in AnnouncementService.ResolveScoringBonuses(_contract, state.AnnouncementClaims.ToArray(), []))
            _points[(int)bonus.AwardedToSeat.GetTeam()] += bonus.Points;
        if (state.CurrentTrick is { } current)
            foreach (var play in current.Plays)
            {
                _trickSeats[_trickCount] = play.Seat;
                _trickCards[_trickCount++] = play.Card;
            }
    }

    /// <summary>The exact value of a position for <paramref name="root"/>'s team, or null if it needs more than the node budget.</summary>
    public static double? Solve(GameState state, PlayerSeat root, ref int budget)
    {
        if (state.Phase != GamePhase.Playing) return null;
        var solver = new BeloteEndgameSolver(state, root, budget);
        try
        {
            return solver.Search(state.CurrentPlayerSeat, double.NegativeInfinity, double.PositiveInfinity);
        }
        catch (Aborted)
        {
            return null;
        }
        finally
        {
            budget -= solver._nodes;
        }
    }

    private double Search(PlayerSeat seat, double alpha, double beta)
    {
        if (++_nodes > _limit) throw new Aborted();
        var hand = _hands[(int)seat];
        var maximizing = seat.GetTeam() == _rootTeam;
        var best = maximizing ? double.NegativeInfinity : double.PositiveInfinity;
        var moves = _moves[_depth];
        var count = Legal(seat, hand, moves);
        _depth++;
        for (var move = 0; move < count; move++)
        {
            var card = moves[move];
            var index = hand.IndexOf(card);
            hand.RemoveAt(index);
            _trickSeats[_trickCount] = seat;
            _trickCards[_trickCount++] = card;

            double value;
            if (_trickCount < 4) value = Search(seat.NextCounterClockwise(), alpha, beta);
            else
            {
                var winner = Winner();
                var team = (int)winner.GetTeam();
                var points = 0;
                for (var play = 0; play < 4; play++) points += CardPointValues.GetPoints(_trickCards[play], _contract);
                var saved = (Cards: (Card[])_trickCards.Clone(), Seats: (PlayerSeat[])_trickSeats.Clone());
                _points[team] += points;
                _tricks[team]++;
                _trickCount = 0;
                if (_hands[0].Count == 0 && _hands[1].Count == 0 && _hands[2].Count == 0 && _hands[3].Count == 0)
                {
                    _points[team] += 10;
                    value = Terminal();
                    _points[team] -= 10;
                }
                else value = Search(winner, alpha, beta);
                _points[team] -= points;
                _tricks[team]--;
                saved.Cards.CopyTo(_trickCards, 0);
                saved.Seats.CopyTo(_trickSeats, 0);
                _trickCount = 4;
            }

            _trickCount--;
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
        _depth--;
        return best;
    }

    private PlayerSeat Winner()
    {
        var lead = _trickCards[0].Suit;
        var best = 0;
        for (var play = 1; play < _trickCount; play++)
            if (CardRules.Beats(_trickCards[play], _trickCards[best], lead, _contract)) best = play;
        return _trickSeats[best];
    }

    // The same rules as PlayRules: follow suit, overtake in trumps and All Trumps, otherwise trump unless partner wins.
    private int Legal(PlayerSeat seat, List<Card> hand, Card[] moves)
    {
        if (_trickCount == 0) return Copy(hand, moves, _ => true);
        var lead = _trickCards[0].Suit;
        var winnerIndex = 0;
        for (var play = 1; play < _trickCount; play++)
            if (CardRules.Beats(_trickCards[play], _trickCards[winnerIndex], lead, _contract)) winnerIndex = play;
        var winning = _trickCards[winnerIndex];

        if (Any(hand, card => card.Suit == lead))
        {
            if (lead == _trump || _contract == ContractType.AllTrump)
            {
                var higher = Copy(hand, moves, card => card.Suit == lead && CardRules.Beats(card, winning, lead, _contract));
                if (higher > 0) return higher;
            }
            return Copy(hand, moves, card => card.Suit == lead);
        }
        if (_trump is not { } trump || _trickSeats[winnerIndex].GetTeam() == seat.GetTeam() ||
            !Any(hand, card => card.Suit == trump))
            return Copy(hand, moves, _ => true);
        if (winning.Suit != trump) return Copy(hand, moves, card => card.Suit == trump);
        var over = Copy(hand, moves, card => card.Suit == trump && CardRules.Beats(card, winning, lead, _contract));
        return over > 0 ? over : Copy(hand, moves, _ => true);
    }

    private static bool Any(List<Card> hand, Func<Card, bool> match)
    {
        foreach (var card in hand) if (match(card)) return true;
        return false;
    }

    private static int Copy(List<Card> hand, Card[] moves, Func<Card, bool> match)
    {
        var count = 0;
        foreach (var card in hand) if (match(card)) moves[count++] = card;
        return count;
    }

    private double Terminal()
    {
        var own = _points[(int)_rootTeam];
        var other = _points[1 - (int)_rootTeam];
        var won = _tricks[(int)_rootTeam];
        return own - other + (own > other ? 70 : own < other ? -70 : 0) + (won == 8 ? 90 : won == 0 ? -90 : 0);
    }
}
