namespace BelotRoom.Api.Rooms;

public sealed record LegalActionsSnapshot(
    IReadOnlyList<CardDto> PlayableCards,
    bool CanAnnounce);