namespace BelotRuse.Api.Rooms;

public sealed record CardPlaySubmissionResult(
    TrickUpdate PublicState,
    GameSnapshot PrivateSnapshot)
{
    public long Version { get; init; }
    public IReadOnlyList<AnnouncementUpdate> Announcements { get; init; } = [];
}
