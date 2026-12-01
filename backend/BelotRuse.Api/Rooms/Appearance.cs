using BelotRuse.Game.Match;

namespace BelotRuse.Api.Rooms;

// The fixed choices players pick from; the client maps ids to artwork and colours.
public static class Appearance
{
    public static readonly IReadOnlySet<string> Avatars = new HashSet<string>(StringComparer.Ordinal)
    {
        "fox", "bear", "panda", "frog", "owl", "tiger", "octopus", "lion",
        "cat", "dog", "penguin", "unicorn", "spade", "heart", "diamond", "club"
    };

    public static readonly IReadOnlySet<string> Colors = new HashSet<string>(StringComparer.Ordinal)
    {
        "gold", "ruby", "sapphire", "emerald", "violet", "teal", "coral", "slate"
    };

    public const string BotAvatar = "robot";

    private static readonly string[] SeatAvatars = ["fox", "owl", "bear", "cat"];
    private static readonly string[] SeatColors = ["gold", "sapphire", "emerald", "ruby"];

    public static string DefaultAvatar(PlayerSeat seat) => SeatAvatars[(int)seat];
    public static string DefaultColor(PlayerSeat seat) => SeatColors[(int)seat];
}
