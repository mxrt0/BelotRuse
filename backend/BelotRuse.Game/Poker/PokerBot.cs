namespace BelotRuse.Game.Poker;

// Everything a poker bot may know: its own hole cards plus what the whole table can see.
public sealed record PokerBotObservation(int Seat, IReadOnlyList<PokerCard> HoleCards,
    IReadOnlyList<PokerCard> Board, int Pot, int CurrentBet, int RoundBet, int Chips, int ToCall,
    int BigBlind, int Opponents, bool CanRaise, int MinimumRaiseTo, int MaximumRaiseTo)
{
    public static PokerBotObservation From(PokerGame game, int seat)
    {
        var player = game.Player(seat);
        return new PokerBotObservation(seat, player.Cards.ToArray(), game.Board.ToArray(), game.Pot,
            game.CurrentBet, player.RoundBet, player.Chips, game.ToCall(seat), game.BigBlind,
            game.Players.Count(other => other.Seat != seat && other.InHand && !other.Folded),
            game.CanRaise(seat), game.MinimumRaiseTo, player.RoundBet + player.Chips);
    }
}

public sealed record PokerBotDecision(string Action, int Amount = 0);

public sealed class PokerBot(Random? random = null)
{
    private const int Samples = 160;
    private static readonly PokerCard[] Deck = Enumerable.Range(0, 4)
        .SelectMany(suit => Enumerable.Range(2, 13).Select(rank => new PokerCard(rank, suit))).ToArray();
    private readonly Random _random = random ?? Random.Shared;

    public PokerBotDecision Decide(PokerBotObservation view)
    {
        var equity = Equity(view);
        var raiseAt = Math.Clamp(1.6 / (view.Opponents + 1), 0.3, 0.7);
        if (view.CanRaise && equity >= raiseAt)
            return new PokerBotDecision("Raise", RaiseTo(view, equity >= raiseAt + 0.2));
        if (view.ToCall == 0) return new PokerBotDecision("Check");
        // Call when the estimated share of the pot beats the price, with a small cushion against marginal spots.
        var potOdds = (double)view.ToCall / (view.Pot + view.ToCall);
        var cheap = view.Board.Count == 0 && view.ToCall <= view.BigBlind && equity >= 0.8 / (view.Opponents + 1);
        return equity >= potOdds + 0.04 || cheap ? new PokerBotDecision("Call") : new PokerBotDecision("Fold");
    }

    // Monte Carlo share of the pot against random hands drawn only from cards the bot cannot see.
    public double Equity(PokerBotObservation view)
    {
        if (view.Opponents == 0) return 1;
        var known = view.HoleCards.Concat(view.Board).ToHashSet();
        var unseen = Deck.Where(card => !known.Contains(card)).ToArray();
        var boardNeeded = 5 - view.Board.Count;
        var draw = boardNeeded + view.Opponents * 2;
        var won = 0.0;
        for (var sample = 0; sample < Samples; sample++)
        {
            for (var index = 0; index < draw; index++)
            {
                var other = _random.Next(index, unseen.Length);
                (unseen[index], unseen[other]) = (unseen[other], unseen[index]);
            }
            var board = view.Board.Concat(unseen.Take(boardNeeded)).ToArray();
            var mine = PokerHandEvaluator.Evaluate(view.HoleCards.Concat(board).ToArray()).Score;
            var best = mine;
            var ties = 1;
            for (var opponent = 0; opponent < view.Opponents; opponent++)
            {
                var start = boardNeeded + opponent * 2;
                var score = PokerHandEvaluator.Evaluate([unseen[start], unseen[start + 1], .. board]).Score;
                if (score > best) { best = score; ties = 1; }
                else if (score == best) ties++;
            }
            if (best == mine) won += 1.0 / ties;
        }
        return won / Samples;
    }

    private static int RaiseTo(PokerBotObservation view, bool strong)
    {
        var size = (int)Math.Round((view.Pot + view.ToCall) * (strong ? 0.9 : 0.6));
        var target = view.CurrentBet + Math.Max(size, view.BigBlind);
        // Short stacks may only go all-in; the engine accepts that below the minimum raise.
        return Math.Min(view.MaximumRaiseTo, Math.Max(view.MinimumRaiseTo, target));
    }
}
