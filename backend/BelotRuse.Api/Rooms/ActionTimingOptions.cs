namespace BelotRuse.Api.Rooms;

public sealed record ActionTimingOptions
{
    public int CutSeconds { get; init; } = 15;
    public int TurnSeconds { get; init; } = 30;
    // How long the first person waiting for a quick match waits before bots fill the empty seats.
    public int QuickMatchSeconds { get; init; } = 20;
}

public sealed record TimedRoomUpdate(RoomChanged Change, PlayerCallout? Callout)
{
    public IReadOnlyList<PlayerCallout> AdditionalCallouts { get; init; } = [];
}
