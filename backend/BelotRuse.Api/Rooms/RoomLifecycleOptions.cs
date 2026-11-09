namespace BelotRuse.Api.Rooms;

public sealed record RoomLifecycleOptions
{
    public int AbandonedMinutes { get; init; } = 30;
    public int MaxRooms { get; init; } = 200;
}
