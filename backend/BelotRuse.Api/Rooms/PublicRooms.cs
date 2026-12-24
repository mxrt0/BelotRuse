using System.Globalization;
using System.Text;
using System.Text.Json.Serialization;

namespace BelotRuse.Api.Rooms;

// One public room as the Belote and poker browsers list it. Private rooms are never listed.
public sealed record PublicRoomView(
    string Code,
    string? Name,
    string HostName,
    int Humans,
    int Bots,
    int MaxPlayers,
    bool InGame,
    bool Joinable)
{
    /// <summary>"ruse" or "classic" for Belote rooms; left out for poker.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? RuleSet { get; init; }

    /// <summary>Who sits at the table: people first with the host leading, then bots.</summary>
    public IReadOnlyList<PublicSeatView> Players { get; init; } = [];

    public static IReadOnlyList<PublicSeatView> Order(IEnumerable<PublicSeatView> players) =>
        [.. players.OrderBy(player => player.IsBot).ThenByDescending(player => player.IsHost)];
}

/// <summary>Someone at a public table, as anyone who opens the table to watch would see them.</summary>
public sealed record PublicSeatView(string Name, bool IsHost, bool IsBot)
{
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Photo { get; init; }
    /// <summary>Belote only: the drawn avatar and its colour.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Avatar { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Color { get; init; }
}

public static class RoomNames
{
    public const int MaxLength = 30;
    public const int MaxListed = 50;

    // Trims and cleans a room name shown to strangers; an empty name means "use the host's name".
    // Control and formatting characters (such as text-direction overrides) are dropped and runs of
    // whitespace become one space.
    public static string? Normalize(string? name)
    {
        if (name is null) return null;
        var cleaned = new StringBuilder(name.Length);
        foreach (var character in name)
        {
            var category = char.GetUnicodeCategory(character);
            if (category is UnicodeCategory.Control or UnicodeCategory.Format) continue;
            if (char.IsWhiteSpace(character))
            {
                if (cleaned.Length > 0 && cleaned[^1] != ' ') cleaned.Append(' ');
                continue;
            }
            cleaned.Append(character);
        }
        var result = cleaned.ToString().Trim();
        if (result.Length > MaxLength)
            throw new ArgumentException($"Room names can have at most {MaxLength} characters.");
        if (NameFilter.IsOffensive(result)) throw new ArgumentException("Please choose a different room name.");
        return result.Length == 0 ? null : result;
    }

    // Joinable rooms first, then the busiest, then the newest.
    public static IReadOnlyList<PublicRoomView> Order(IEnumerable<(PublicRoomView Room, DateTimeOffset CreatedAt)> rooms) =>
        rooms.OrderByDescending(entry => entry.Room.Joinable)
            .ThenByDescending(entry => entry.Room.Humans)
            .ThenByDescending(entry => entry.CreatedAt)
            .Take(MaxListed)
            .Select(entry => entry.Room)
            .ToArray();
}
