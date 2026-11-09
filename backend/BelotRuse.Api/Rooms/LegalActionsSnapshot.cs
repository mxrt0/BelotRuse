namespace BelotRuse.Api.Rooms;

public sealed record LegalActionsSnapshot(
    IReadOnlyList<CardDto> PlayableCards,
    IReadOnlyList<string> AvailableBidActions,
    IReadOnlyList<string> AvailableContracts,
    IReadOnlyList<AvailableAnnouncementDto> AvailableAnnouncements,
    bool CanDropRemaining)
{
    public IReadOnlyList<CardDto> BeloteCards { get; init; } = [];
}
