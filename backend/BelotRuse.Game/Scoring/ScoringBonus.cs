using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;

namespace BelotRuse.Game.Scoring;

public sealed record ScoreBonus(
    string Code,
    PlayerSeat AwardedToSeat,
    int Points)
{
    public IReadOnlyList<Card> Cards { get; init; } = [];
    public bool IsBelote => Code.StartsWith("belote:", StringComparison.Ordinal);
}
