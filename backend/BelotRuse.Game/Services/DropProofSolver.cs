
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;

namespace BelotRuse.Game.Services;

public interface IDropSimulation
{
    GameState Clone(GameState state);

    IReadOnlyList<Card> GetLegalCards(
        GameState state,
        PlayerSeat seat);

    void PlayCard(
        GameState state,
        PlayerSeat seat,
        Card card);

    string GetPositionKey(GameState state);
}

public sealed class DropProofSolver
{
    private readonly IDropSimulation _simulation;

    public DropProofSolver(IDropSimulation simulation)
    {
        _simulation = simulation ?? throw new ArgumentNullException(nameof(simulation));
    }

    public bool CanGuaranteeEveryTrick(
        GameState original,
        PlayerSeat claimant,
        int maximumPositions = 100_000)
    {
        ArgumentNullException.ThrowIfNull(original);

        if (maximumPositions < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(maximumPositions));
        }

        if (original.Phase != GamePhase.Playing || original.Contract is null ||
            original.CurrentPlayerSeat != claimant)
        {
            return false;
        }

        var player = original.Players.SingleOrDefault(player => player.Seat == claimant);
        if (player is null || player.Hand.Count == 0 ||
            original.Players.Count != 4 ||
            original.Players.Any(other => other.Hand.Count != player.Hand.Count))
        {
            return false;
        }

        if (original.CurrentTrick is not null &&
            original.CurrentTrick.Plays.Count > 0)
        {
            return false;
        }

        var states = new Dictionary<string, bool>();
        var explored = 0;

        try
        {
            var initial = _simulation.Clone(original);

            return Prove(
                initial,
                claimant,
                states,
                ref explored,
                maximumPositions);
        }
        catch (SearchLimitExceededException)
        {
            return false;
        }
    }

    private bool Prove(
        GameState state,
        PlayerSeat claimant,
        Dictionary<string, bool> memo,
        ref int explored,
        int maximumPositions)
    {
        if (state.Phase == GamePhase.Scoring)
        {
            return true;
        }

        if (state.Phase != GamePhase.Playing)
        {
            return false;
        }

        var key = _simulation.GetPositionKey(state);

        if (memo.TryGetValue(key, out var cached))
        {
            return cached;
        }

        if (++explored > maximumPositions)
        {
            throw new SearchLimitExceededException();
        }

        var seat = state.CurrentPlayerSeat;

        var cards = _simulation.GetLegalCards(state, seat);

        if (cards.Count == 0)
        {
            memo[key] = false;
            return false;
        }

        foreach (var card in cards)
        {
            var next = _simulation.Clone(state);
            var completedBefore = next.CompletedTricks.Count;

            _simulation.PlayCard(next, seat, card);

            if (next.CompletedTricks.Count > completedBefore)
            {
                var winner = CardRules.GetWinningPlay(
                    next.CompletedTricks[^1],
                    next.Contract!.Value).Seat;

                if (winner != claimant)
                {
                    memo[key] = false;
                    return false;
                }
            }

            if (!Prove(
                next,
                claimant,
                memo,
                ref explored,
                maximumPositions))
            {
                memo[key] = false;
                return false;
            }
        }

        memo[key] = true;
        return true;
    }

    private sealed class SearchLimitExceededException : Exception;
}
