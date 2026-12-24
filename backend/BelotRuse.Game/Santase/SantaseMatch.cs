using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Santase;

/// <summary>A Santase match: deals until one player reaches 11 game points. The loser of each deal deals the next.</summary>
public sealed class SantaseMatch
{
    public const int WinningScore = 11;

    private readonly int[] _score = new int[2];
    private readonly List<SantaseDealResult> _history = [];

    public SantaseDeal Deal { get; private set; }
    public IReadOnlyList<int> Score => _score;
    public IReadOnlyList<SantaseDealResult> History => _history;
    public int? Winner { get; private set; }

    public SantaseMatch(int firstDealer) : this(firstDealer, SantaseCards.Shuffled()) { }

    internal SantaseMatch(int firstDealer, IReadOnlyList<Card> deck)
    {
        Deal = new SantaseDeal(firstDealer, deck);
    }

    public void Apply(SantaseAction action)
    {
        if (Winner is not null) throw new InvalidOperationException("Мачът е приключил.");
        Deal.Apply(action);
        if (Deal.Result is not { } result) return;
        _score[result.Winner] += result.GamePoints;
        _history.Add(result);
        if (_score[result.Winner] >= WinningScore) Winner = result.Winner;
    }

    /// <summary>A player gives up the match: the other one wins it at once, with the score as it stands.</summary>
    public void Forfeit(int seat)
    {
        if (Winner is not null) throw new InvalidOperationException("Мачът е приключил.");
        Winner = 1 - seat;
    }

    public void StartNextDeal() => StartNextDeal(SantaseCards.Shuffled());

    internal void StartNextDeal(IReadOnlyList<Card> deck)
    {
        if (Winner is not null) throw new InvalidOperationException("Мачът е приключил.");
        if (Deal.Result is not { } last) throw new InvalidOperationException("Раздаването още не е приключило.");
        Deal = new SantaseDeal(1 - last.Winner, deck);
    }
}
