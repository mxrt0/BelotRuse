using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;

namespace BelotRuse.Game.Services;

public sealed class DropAnnouncementGuard
{
    public bool CanAutomaticallyFinish(GameState state)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Playing)
        {
            return false;
        }

        if (state.CompletedTricks.Count == 0)
        {
            return false;
        }

        if (state.CurrentTrick is not null &&
            state.CurrentTrick.Plays.Count > 0)
        {
            return false;
        }

        if (state.Contract is null)
        {
            return false;
        }

        if (state.Contract == ContractType.NoTrump)
        {
            return true;
        }

        if (state.Contract == ContractType.AllTrump)
        {
            return !state.Players
                .SelectMany(player => player.Hand)
                .Any(card =>
                    card.Rank is Rank.King or Rank.Queen);
        }

        if (!Enum.TryParse<Suit>(
            state.Contract.Value.ToString(),
            out var trumpSuit))
        {
            return false;
        }

        return !state.Players
            .SelectMany(player => player.Hand)
            .Any(card =>
                card.Suit == trumpSuit &&
                card.Rank is Rank.King or Rank.Queen);
    }
}