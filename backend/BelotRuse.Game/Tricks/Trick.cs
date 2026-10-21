using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Tricks;

public sealed class Trick
{
    private readonly List<PlayedCard> _plays = new();
    private readonly IReadOnlyList<PlayedCard> _playsView;

    public PlayerSeat LeaderSeat { get; }

    public IReadOnlyList<PlayedCard> Plays => _playsView;

    public Suit? LeadSuit =>
        _plays.Count == 0 ? null : _plays[0].Card.Suit;

    public bool IsComplete => _plays.Count == 4;

    public Trick(PlayerSeat leaderSeat)
    {
        if (!Enum.IsDefined(leaderSeat))
        {
            throw new ArgumentOutOfRangeException(nameof(leaderSeat));
        }

        LeaderSeat = leaderSeat;
        _playsView = _plays.AsReadOnly();
    }

    internal void AddPlay(PlayedCard play)
    {
        if (IsComplete)
        {
            throw new InvalidOperationException(
                "This trick already contains four cards.");
        }

        var expectedSeat = LeaderSeat;

        for (var i = 0; i < _plays.Count; i++)
        {
            expectedSeat = expectedSeat.NextCounterClockwise();
        }

        if (play.Seat != expectedSeat)
        {
            throw new InvalidOperationException(
                "The card was played out of turn.");
        }

        _plays.Add(play);
    }
}