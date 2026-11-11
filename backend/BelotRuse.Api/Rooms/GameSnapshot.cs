namespace BelotRuse.Api.Rooms;

public sealed record CardDto(
    string Suit,
    string Rank);

public sealed record GamePlayerInfo(
    string DisplayName,
    string Seat,
    int CardCount);

public sealed record GameSnapshot(
    string RoomCode,
    string YourSeat,
    string Phase,
    string DealerSeat,
    string CurrentPlayerSeat,
    IReadOnlyList<GamePlayerInfo> Players,
    IReadOnlyList<CardDto> YourHand)
{
    public DateTimeOffset? NextDealAtUtc { get; init; }
    public DateTimeOffset? ActionDeadlineUtc { get; init; }
    public DateTimeOffset? ActionStartsUtc { get; init; }
    public DateTimeOffset ServerTimeUtc { get; init; }
    public int ActionDurationSeconds { get; init; }
}
