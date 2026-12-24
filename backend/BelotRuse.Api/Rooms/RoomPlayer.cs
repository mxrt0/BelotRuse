using BelotRuse.Game.Bots;
using BelotRuse.Game.Match;

namespace BelotRuse.Api.Rooms;

public sealed record RoomPlayer(
    string ConnectionId,
    string DisplayName,
    PlayerSeat Seat,
    bool IsHost,
    string ReconnectToken,
    bool IsConnected = true)
{
    public bool IsBot { get; init; }
    public BotLevel BotLevel { get; init; } = BotLevel.Normal;
    public DateTimeOffset? LastReactionAt { get; init; }
    // Set while the player is offline, for handing over an absent host's room.
    public DateTimeOffset? DisconnectedAt { get; init; }
    public string? Avatar { get; init; }
    public string? Color { get; init; }
    // Set by the server from a signed-in player's account; never from what the client sends.
    public string? Photo { get; init; }
    // The signed-in player's account, set alongside Photo. Used only to save results; never sent to clients.
    public Guid? UserId { get; init; }
    // The signed-in player's Belote rating when they joined, shown as a rank badge. Null for guests and new players.
    public int? Rating { get; init; }
    // Premium runs until then (from the account); the seat shows it and may send premium reactions.
    public DateTimeOffset? PremiumUntil { get; init; }
    // The address of a signed-in player's page. Random, so it says nothing about the account.
    public Guid? PublicId { get; init; }
}
