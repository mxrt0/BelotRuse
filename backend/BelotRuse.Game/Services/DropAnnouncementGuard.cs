using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;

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

        // Automatic play must not silently consume an optional belote claim.
        var suits = state.Contract == ContractType.AllTrump
            ? Enum.GetValues<Suit>()
            : new[] { CardRules.GetTrumpSuit(state.Contract.Value)!.Value };

        return !state.Players.Any(player => suits.Any(suit =>
            player.Hand.Contains(new Card(suit, Rank.King)) &&
            player.Hand.Contains(new Card(suit, Rank.Queen)) &&
            !state.BeloteDeclarations.Any(declaration =>
                declaration.Seat == player.Seat && declaration.Suit == suit)));
    }
}
