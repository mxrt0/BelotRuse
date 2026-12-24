using System.Text.Json;
using System.Text.Json.Serialization;
using BelotRuse.Api.Rooms;

namespace BelotRuse.Api.Accounts;

/// <summary>Table preferences saved to an account. Mirrors the frontend's TableSettings; null means "not set".</summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ProfileSettings
{
    public bool? Sound { get; init; }
    public bool? Vibration { get; init; }
    public bool? Ascending { get; init; }
    public string? Avatar { get; init; }
    public string? Color { get; init; }
    public string? Felt { get; init; }
    public string? CardBack { get; init; }
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record Profile(string DisplayName, ProfileSettings Settings)
{
    public static readonly Profile Empty = new("", new ProfileSettings());
}

public static class ProfileRules
{
    public const int MaxDisplayName = 24;
    public const int MaxRequestBytes = 2048;
    private const int MaxThemeId = 20;

    // Who may open a player's page.
    public const string Players = "players";
    public const string Friends = "friends";
    public const string Nobody = "nobody";
    public static readonly IReadOnlySet<string> Visibilities = new HashSet<string>(StringComparer.Ordinal) { Players, Friends, Nobody };
    /// <summary>Shown when a player never chose a name.</summary>
    public const string Unnamed = "Играч";

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    /// <summary>Parses and checks a PUT /api/profile body. Returns null with an error message when it is rejected.</summary>
    public static (Profile? Profile, string? Error) Parse(string body)
    {
        Profile? profile;
        try
        {
            profile = JsonSerializer.Deserialize<Profile>(body, Json);
        }
        catch (JsonException)
        {
            return (null, "Invalid profile.");
        }

        if (profile is null || profile.Settings is null) return (null, "Invalid profile.");
        var name = (profile.DisplayName ?? "").Trim();
        if (name.Length > MaxDisplayName) return (null, "Display names can have at most 24 characters.");
        if (name.Any(char.IsControl)) return (null, "Invalid display name.");
        if (Rooms.NameFilter.IsOffensive(name)) return (null, Rooms.NameFilter.Rejected);

        var settings = profile.Settings;
        if (settings.Avatar is not null && !Appearance.Avatars.Contains(settings.Avatar)) return (null, "Unknown avatar.");
        if (settings.Color is not null && !Appearance.Colors.Contains(settings.Color)) return (null, "Unknown colour.");
        // Felt and card-back ids live in the frontend's theme list; the client ignores ids it does not know.
        if (!IsThemeId(settings.Felt) || !IsThemeId(settings.CardBack)) return (null, "Unknown theme.");
        return (profile with { DisplayName = name }, null);
    }

    private static bool IsThemeId(string? value) =>
        value is null || value.Length is > 0 and <= MaxThemeId && value.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-');
}
