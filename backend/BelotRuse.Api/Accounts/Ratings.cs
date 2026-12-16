namespace BelotRuse.Api.Accounts;

/// <summary>A player's rating in one game. Games counts rated matches; Peak is the best rating so far.</summary>
public sealed record PlayerRating(int Rating, int Peak, int Games);

/// <summary>
/// Elo for Belote teams and Santase players, kept per game. Only bot-free matches count, the same games that count
/// toward win rates. A team's strength is the average of its seats (in Santase a team is one player); guests count as a new player. Every signed-in player
/// on a team moves by the same expected-score gap, scaled by their own K (bigger while still new).
/// </summary>
public static class RatingRules
{
    public const int Start = 1000;
    public const int NewPlayerGames = 10;
    public const int NewPlayerK = 40;
    public const int SettledK = 24;

    public static int K(int games) => games < NewPlayerGames ? NewPlayerK : SettledK;

    public static bool Counts(MatchRecord match) =>
        match.Game is MatchRecord.Belote or MatchRecord.Santase && !match.HasBots && match.HasAccounts && match.RuleSet != "custom" &&
        match.Seats.Any(seat => seat.Place == 1) && match.Seats.Any(seat => seat.Place != 1);

    /// <summary>Probability that a team rated <paramref name="team"/> beats one rated <paramref name="opponents"/>.</summary>
    public static double Expected(double team, double opponents) => 1 / (1 + Math.Pow(10, (opponents - team) / 400));

    /// <summary>Each signed-in player's rating change for a finished match; empty when the match doesn't count.</summary>
    public static IReadOnlyDictionary<Guid, int> Changes(MatchRecord match, IReadOnlyDictionary<Guid, PlayerRating> current)
    {
        if (!Counts(match)) return new Dictionary<Guid, int>();
        int RatingOf(MatchSeat seat) => seat.UserId is { } id && current.TryGetValue(id, out var rating) ? rating.Rating : Start;
        var winners = match.Seats.Where(seat => seat.Place == 1).ToArray();
        var losers = match.Seats.Where(seat => seat.Place != 1).ToArray();
        var winnersRating = winners.Average(RatingOf);
        var losersRating = losers.Average(RatingOf);
        var winnersGain = 1 - Expected(winnersRating, losersRating);

        var changes = new Dictionary<Guid, int>();
        foreach (var seat in match.Seats)
        {
            if (seat.UserId is not { } id) continue;
            var k = K(current.TryGetValue(id, out var rating) ? rating.Games : 0);
            var gap = seat.Place == 1 ? winnersGain : -winnersGain;
            changes[id] = (int)Math.Round(k * gap, MidpointRounding.AwayFromZero);
        }
        return changes;
    }

    public static PlayerRating Apply(PlayerRating? before, int change)
    {
        var rating = (before?.Rating ?? Start) + change;
        return new PlayerRating(rating, Math.Max(before?.Peak ?? Start, rating), (before?.Games ?? 0) + 1);
    }
}
