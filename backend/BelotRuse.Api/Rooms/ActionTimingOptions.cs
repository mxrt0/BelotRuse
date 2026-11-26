namespace BelotRuse.Api.Rooms;

public sealed record ActionTimingOptions
{
    public int CutSeconds { get; init; } = 15;
    public int TurnSeconds { get; init; } = 30;
}

public sealed record TimedRoomUpdate(RoomChanged Change, PlayerCallout? Callout)
{
    public IReadOnlyList<PlayerCallout> AdditionalCallouts { get; init; } = [];
}
