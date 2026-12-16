namespace BelotRuse.Api.Rooms;

/// <summary>
/// The table reactions (emojis and quick chats) every game accepts. Mirrors frontend/src/services/callouts.ts:
/// a new reaction must be added in both places.
/// </summary>
public static class TableReactions
{
    public static readonly IReadOnlySet<string> Allowed = new HashSet<string>(StringComparer.Ordinal)
    {
        "Smile", "Laugh", "Surprise", "Applause", "Snore", "Rage", "GoldTooth", "ThumbsUp", "Cry", "OhMy", "Bravo",
        "Thanks", "KeepItUp", "WellPlayed", "Almost", "Brave", "RunBot", "Balright", "Sorry", "LearnRules", "Ok", "Kidding"
    };

    /// <summary>The shortest time between two reactions from one seat.</summary>
    public static readonly TimeSpan Interval = TimeSpan.FromSeconds(2);

    public static void Validate(string reaction)
    {
        if (reaction is null || !Allowed.Contains(reaction))
            throw new ArgumentException("Unknown table reaction.", nameof(reaction));
    }
}
