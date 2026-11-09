using System.Text;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;

namespace BelotRuse.Game.Services;

public sealed class DropSimulation : IDropSimulation
{
    private readonly TrickService _tricks = new(new PlayRules(), new AnnouncementService());

    public GameState Clone(GameState state) => state.CloneForSimulation();

    public IReadOnlyList<Card> GetLegalCards(GameState state, PlayerSeat seat) =>
        _tricks.GetLegalCards(state, seat);

    public void PlayCard(GameState state, PlayerSeat seat, Card card) =>
        _tricks.PlayCard(state, seat, card);

    public string GetPositionKey(GameState state)
    {
        var key = new StringBuilder();
        key.Append((int)state.Phase).Append(':')
            .Append(state.Contract).Append(':')
            .Append((int)state.CurrentPlayerSeat);

        // Hand order and earlier trick history cannot change future legal plays.
        foreach (var player in state.Players.OrderBy(player => player.Seat))
        {
            uint mask = 0;
            foreach (var card in player.Hand)
                mask |= 1u << ((int)card.Suit * 8 + (int)card.Rank);
            key.Append('|').Append((int)player.Seat).Append(':').Append(mask);
        }

        if (state.CurrentTrick is { } trick)
            foreach (var play in trick.Plays)
                key.Append('/').Append((int)play.Seat).Append(':')
                    .Append((int)play.Card.Suit * 8 + (int)play.Card.Rank);

        return key.ToString();
    }
}
