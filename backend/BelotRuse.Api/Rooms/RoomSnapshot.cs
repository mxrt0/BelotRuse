using BelotRuse.Game.Scoring;

namespace BelotRuse.Api.Rooms;

public sealed record RoomPlayerInfo(
    string DisplayName,
    string Seat,
    bool IsHost,
    bool IsConnected)
{
    public bool IsBot { get; init; }
    public string? BotLevel { get; init; }
    public string Avatar { get; init; } = "";
    public string Color { get; init; } = "";
    public string? Photo { get; init; }
    public int? Rating { get; init; }
    /// <summary>Shown as a gold frame on the seat; public, like the rating.</summary>
    public bool IsPremium { get; init; }
    /// <summary>The address of a signed-in player's page; null for guests and bots.</summary>
    public Guid? PlayerId { get; init; }
}

public sealed record RoomSnapshot(
    string Code,
    IReadOnlyList<RoomPlayerInfo> Players,
    bool CanStart)
{
    public int TurnSeconds { get; init; }
    public bool IsPublic { get; init; }
    public string? RoomName { get; init; }
    public int SpectatorCount { get; init; }
    public bool IsQuick { get; init; }
    /// <summary>The weekly cup this quick table plays for, if any.</summary>
    public string? CupId { get; init; }
    /// <summary>"ruse" or "classic"; chosen by the host in the lobby.</summary>
    public string RuleSet { get; init; } = "ruse";
    /// <summary>The single rules the table plays; the preset's defaults unless the host changed them.</summary>
    public HouseRulesView HouseRules { get; init; } = HouseRulesView.From(RuleSets.Defaults(BeloteRuleSet.Ruse));
    /// <summary>True when any house rule differs from the preset; such matches are not rated.</summary>
    public bool IsCustomRules { get; init; }
}

/// <summary>House rules as clients see them: kertik on, four aces in No Trump, and the No Trump capot (44 or 35).</summary>
public sealed record HouseRulesView(bool Kertik, bool FourAces, int NoTrumpCapot)
{
    public static HouseRulesView From(HouseRules rules) => new(rules.Kertik, rules.FourAcesInNoTrump, rules.NoTrumpCapot);
}

/// <summary>A signed-in player's seat, as their friends may see it: the game, the room code to join or watch, and the seat's public name and photo.</summary>
public sealed record TableSeat(string Game, string RoomCode, string Name, string? Photo, bool Started, bool Quick = false)
{
    public const string Belote = "belote";
    public const string Poker = "poker";
    public const string Santase = "santase";
}

internal sealed record RoomListing(bool IsPublic, string? Name, DateTimeOffset CreatedAt);
