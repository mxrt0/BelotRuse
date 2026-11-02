namespace BelotRuse.Api.Rooms;

public sealed record PlayedCardInfo(
    string Seat,
    CardDto Card);

public sealed record TrickSnapshot(
    IReadOnlyList<PlayedCardInfo> Plays,
    string? WinnerSeat);