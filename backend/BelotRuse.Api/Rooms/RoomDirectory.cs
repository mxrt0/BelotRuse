using System.Threading.RateLimiting;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Santase;

namespace BelotRuse.Api.Rooms;

/// <summary>Every game's public tables at once, for the "Маси" page.</summary>
public sealed record PublicTablesView(
    IReadOnlyList<PublicRoomView> Belote,
    IReadOnlyList<PublicRoomView> Poker,
    IReadOnlyList<PublicRoomView> Santase);

/// <summary>Which game a room code belongs to, so "Влез с код" on the home page can open the right one.</summary>
public sealed record RoomLookup(string Game);

/// <summary>
/// Read-only HTTP views over the three games' rooms. Nothing here changes a room; joining still goes through the hubs.
/// Codes are looked up under a per-address limit, so they can't be scanned in bulk.
/// </summary>
public static class RoomDirectory
{
    public const string LookupPolicy = "room-lookup";
    // Generous on purpose: behind a proxy without ReverseProxy:ClientIpHeader many visitors share one address, and with
    // about a billion codes for a few dozen live rooms, guessing at this rate finds nothing anyway.
    public const int LookupsPerMinute = 120;

    public static void AddRoomDirectory(this IServiceCollection services) =>
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(LookupPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
                context.RequestServices.GetRequiredService<ClientAddress>().Of(context)
                    ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = LookupsPerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });

    /// <summary>The game a code belongs to, or null. Codes are six letters or digits, in any case.</summary>
    public static string? GameOf(string code, RoomManager belote, PokerRooms poker, SantaseRooms santase)
    {
        var normalized = code.Trim().ToUpperInvariant();
        if (normalized.Length != 6 || !normalized.All(char.IsAsciiLetterOrDigit)) return null;
        if (belote.HasRoom(normalized)) return "belote";
        if (poker.HasRoom(normalized)) return "poker";
        if (santase.HasRoom(normalized)) return "santase";
        return null;
    }

    public static void MapRoomDirectory(this WebApplication app)
    {
        app.MapGet("/api/rooms/public", (RoomManager belote, PokerRooms poker, SantaseRooms santase) =>
            new PublicTablesView(belote.ListPublicRooms(), poker.ListPublic(), santase.ListPublic()));

        app.MapGet("/api/rooms/{code}", (string code, RoomManager belote, PokerRooms poker, SantaseRooms santase) =>
                GameOf(code, belote, poker, santase) is { } game ? Results.Ok(new RoomLookup(game)) : Results.NotFound())
            .RequireRateLimiting(LookupPolicy);
    }
}
