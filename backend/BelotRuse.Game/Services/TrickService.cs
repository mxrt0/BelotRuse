using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Tricks;
using BelotRuse.Game.Announcements;

namespace BelotRuse.Game.Services;

public sealed class TrickService
{
    private readonly PlayRules _playRules;
    private readonly AnnouncementService? _announcementService;

    public TrickService(
    PlayRules playRules,
    AnnouncementService announcementService)
    {
        _playRules = playRules
            ?? throw new ArgumentNullException(nameof(playRules));

        _announcementService = announcementService;
    }

    public PlayResult PlayCard(
        GameState state,
        PlayerSeat actingSeat,
        Card card,
        bool announceBelote = false,
        IReadOnlyList<AvailableAnnouncement>? announcements = null)
    {
        ArgumentNullException.ThrowIfNull(state);
        ArgumentNullException.ThrowIfNull(card);

        var legalCards =
            _playRules.GetLegalCards(state, actingSeat);

        if (!legalCards.Contains(card))
        {
            throw new InvalidOperationException(
                "This card cannot legally be played.");
        }

        BeloteDeclaration? beloteDeclaration = announceBelote
            ? _announcementService!.ValidateBeloteDeclaration(
                state,
                actingSeat,
                card)
            : null;

        var player = state.GetPlayer(actingSeat);

        if (!player.RemoveCard(card))
        {
            throw new InvalidOperationException(
                "The player does not have this card.");
        }

        var trick = state.CurrentTrick;

        if (trick is null)
        {
            trick = new Trick(actingSeat);
            state.CurrentTrick = trick;
        }

        trick.AddPlay(new PlayedCard(actingSeat, card));

        if (announcements is not null)
        {
            foreach (var claim in announcements)
                state.RecordAnnouncement(new AnnouncementClaim(actingSeat, claim.Kind, claim.Cards, claim.Points));
        }

        if (beloteDeclaration is not null)
        {
            state.RecordBeloteDeclaration(beloteDeclaration);
        }

        if (!trick.IsComplete)
        {
            state.CurrentPlayerSeat =
                actingSeat.NextCounterClockwise();

            return new PlayResult(false, null, false);
        }

        var winningPlay = CardRules.GetWinningPlay(
            trick,
            state.Contract!.Value);

        state.ArchiveCurrentTrick(trick);
        state.CurrentPlayerSeat = winningPlay.Seat;

        var dealCompleted =
            state.Players.All(p => p.Hand.Count == 0);

        if (dealCompleted)
        {
            state.Phase = GamePhase.Scoring;
        }

        return new PlayResult(
            true,
            winningPlay.Seat,
            dealCompleted);
    }

    public IReadOnlyList<Card> GetLegalCards(
    GameState state,
    PlayerSeat seat)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Playing ||
            state.CurrentPlayerSeat != seat)
        {
            return [];
        }

        return _playRules.GetLegalCards(state, seat).ToArray();
    }
}