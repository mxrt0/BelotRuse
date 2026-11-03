
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using System.Runtime.CompilerServices;

namespace BelotRuse.Game.Services;

public sealed class DropCardsService
{
    private readonly DropProofSolver _solver;
    private readonly DropAnnouncementGuard _announcements;
    private readonly DropSimulation _positions = new();
    private readonly ConditionalWeakTable<GameState, CachedProof> _proofs = new();

    public DropCardsService()
        : this(new DropProofSolver(new DropSimulation()), new DropAnnouncementGuard()) { }

    public DropCardsService(DropProofSolver solver, DropAnnouncementGuard announcements)
    {
        _solver = solver ?? throw new ArgumentNullException(nameof(solver));
        _announcements = announcements ?? throw new ArgumentNullException(nameof(announcements));
    }

    private sealed class CachedProof
    {
        public string? Position { get; set; }
        public bool CanDrop { get; set; }
    }

    private static readonly Rank[] TrumpStrength =
    [
        Rank.Jack,
        Rank.Nine,
        Rank.Ace,
        Rank.Ten,
        Rank.King,
        Rank.Queen,
        Rank.Eight,
        Rank.Seven
    ];

    public bool CanDrop(GameState state, PlayerSeat seat)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Playing)
        {
            return false;
        }

        if (state.CurrentPlayerSeat != seat)
        {
            return false;
        }

        if (state.CurrentTrick is not null &&
            state.CurrentTrick.Plays.Count > 0)
        {
            return false;
        }

        if (!_announcements.CanAutomaticallyFinish(state))
        {
            return false;
        }

        var player = state.Players.SingleOrDefault(
            player => player.Seat == seat);

        if (player is null || player.Hand.Count == 0)
        {
            return false;
        }

        if (state.Players.Count != 4 ||
            state.Players.Any(
                other => other.Hand.Count != player.Hand.Count))
        {
            return false;
        }

        var otherCards = state.Players
            .Where(other => other.Seat != seat)
            .SelectMany(other => other.Hand)
            .ToArray();

        var trumpSuit = CardRules.GetTrumpSuit(state.Contract!.Value);
        if (trumpSuit is { } trump &&
            CanProveTrumpSweep(player.Hand, otherCards, trump))
        {
            return true;
        }

        // Cache repeated private snapshots, but invalidate after any card changes.
        var proof = _proofs.GetOrCreateValue(state);
        var position = _positions.GetPositionKey(state);
        lock (proof)
        {
            if (proof.Position != position)
            {
                proof.CanDrop = _solver.CanGuaranteeEveryTrick(state, seat, 10_000);
                proof.Position = position;
            }
            return proof.CanDrop;
        }
    }

    public bool CanProveTrumpSweep(
        IReadOnlyCollection<Card> hand,
        IReadOnlyCollection<Card> otherCards,
        Suit trumpSuit)
    {
        if (hand.Count == 0)
        {
            return false;
        }

        if (hand.Any(card => card.Suit != trumpSuit))
        {
            return false;
        }

        var weakestOwnTrump = hand
            .Max(card => Array.IndexOf(
                TrumpStrength,
                card.Rank));

        var otherTrumps = otherCards
            .Where(card => card.Suit == trumpSuit)
            .ToArray();

        if (otherTrumps.Length == 0)
        {
            return true;
        }

        var strongestOtherTrump = otherTrumps
            .Min(card => Array.IndexOf(
                TrumpStrength,
                card.Rank));

        return weakestOwnTrump < strongestOtherTrump;
    }
}
