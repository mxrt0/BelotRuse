using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Services;
using BelotRuse.Game.Tricks;

namespace BelotRuse.Tests.Match;

[TestFixture]
public sealed class DropProofSolverTests
{
    private readonly DropSimulation _simulation = new();

    [TestCase(ContractType.NoTrump, Rank.Ace)]
    [TestCase(ContractType.AllTrump, Rank.Jack)]
    [TestCase(ContractType.Hearts, Rank.Jack)]
    public void MixedSuitWinnersCanBeDropped(ContractType contract, Rank strongest)
    {
        var state = WinningState(contract, strongest);
        var before = _simulation.GetPositionKey(state);

        Assert.That(new DropCardsService().CanDrop(state, PlayerSeat.North), Is.True);
        Assert.That(_simulation.GetPositionKey(state), Is.EqualTo(before));
        Assert.That(state.CompletedTricks, Has.Count.EqualTo(1));
    }

    [Test]
    public void AWinningStrategyIsInsufficientWhenAnotherLeadLoses()
    {
        var state = CreateState(ContractType.NoTrump,
            [new(Suit.Hearts, Rank.Ace), new(Suit.Hearts, Rank.Seven)],
            [new(Suit.Hearts, Rank.King), new(Suit.Clubs, Rank.Seven)],
            [new(Suit.Hearts, Rank.Queen), new(Suit.Clubs, Rank.Eight)],
            [new(Suit.Hearts, Rank.Jack), new(Suit.Clubs, Rank.Nine)]);

        // Cashing the ace first wins both tricks; leading the seven loses.
        Assert.That(new DropCardsService().CanDrop(state, PlayerSeat.North), Is.False);
    }

    [Test]
    public void PartnerWinningDoesNotProveClaimantsSweep()
    {
        var state = CreateState(ContractType.NoTrump,
            [new(Suit.Hearts, Rank.King)], [new(Suit.Hearts, Rank.Seven)],
            [new(Suit.Hearts, Rank.Ace)], [new(Suit.Hearts, Rank.Eight)]);

        Assert.That(new DropCardsService().CanDrop(state, PlayerSeat.North), Is.False);
    }

    [Test]
    public void ATopSideSuitCardCannotBeDroppedWhenAnOpponentCanTrumpIt()
    {
        var state = CreateState(ContractType.Hearts,
            [new(Suit.Hearts, Rank.Jack), new(Suit.Spades, Rank.Ace)],
            [new(Suit.Hearts, Rank.Nine), new(Suit.Clubs, Rank.Seven)],
            [new(Suit.Hearts, Rank.Seven), new(Suit.Spades, Rank.Seven)],
            [new(Suit.Hearts, Rank.Eight), new(Suit.Spades, Rank.Eight)]);

        Assert.That(new DropCardsService().CanDrop(state, PlayerSeat.North), Is.False);
    }

    [Test]
    public void SearchLimitFailsClosedWithoutChangingOriginalState()
    {
        var state = WinningState();
        var before = _simulation.GetPositionKey(state);
        var solver = new DropProofSolver(_simulation);

        Assert.That(solver.CanGuaranteeEveryTrick(state, PlayerSeat.North, 1), Is.False);
        Assert.That(_simulation.GetPositionKey(state), Is.EqualTo(before));
        Assert.That(solver.CanGuaranteeEveryTrick(state, PlayerSeat.North), Is.True);
    }

    [Test]
    public void ClonesIsolateHandsAndPartiallyPlayedTricks()
    {
        var state = WinningState();
        _simulation.PlayCard(state, PlayerSeat.North, state.GetPlayer(PlayerSeat.North).Hand[0]);
        var before = _simulation.GetPositionKey(state);
        var clone = _simulation.Clone(state);

        _simulation.PlayCard(clone, PlayerSeat.West,
            _simulation.GetLegalCards(clone, PlayerSeat.West)[0]);

        Assert.Multiple(() =>
        {
            Assert.That(_simulation.GetPositionKey(state), Is.EqualTo(before));
            Assert.That(state.CurrentTrick!.Plays, Has.Count.EqualTo(1));
            Assert.That(clone.CurrentTrick!.Plays, Has.Count.EqualTo(2));
            Assert.That(state.GetPlayer(PlayerSeat.West).Hand, Has.Count.EqualTo(2));
            Assert.That(clone.GetPlayer(PlayerSeat.West).Hand, Has.Count.EqualTo(1));
        });
    }

    [Test]
    public void CachedProofIsReusedAndInvalidatedAfterHandsChange()
    {
        var simulation = new CountingSimulation();
        var service = new DropCardsService(new DropProofSolver(simulation), new DropAnnouncementGuard());
        var state = WinningState();
        Assert.That(service.CanDrop(state, PlayerSeat.North), Is.True);
        var calls = simulation.CloneCount;
        Assert.That(service.CanDrop(state, PlayerSeat.North), Is.True);
        Assert.That(simulation.CloneCount, Is.EqualTo(calls));

        var north = state.GetPlayer(PlayerSeat.North);
        var west = state.GetPlayer(PlayerSeat.West);
        var ace = new Card(Suit.Spades, Rank.Ace);
        var seven = new Card(Suit.Spades, Rank.Seven);
        north.RemoveCard(ace);
        west.RemoveCard(seven);
        north.AddCard(seven);
        west.AddCard(ace);

        Assert.That(service.CanDrop(state, PlayerSeat.North), Is.False);
        Assert.That(simulation.CloneCount, Is.GreaterThan(calls));
    }

    [Test]
    public void DropIsUnavailableBeforeAnnouncementsOrDuringTrickOrOffTurn()
    {
        var state = WinningState();
        var service = new DropCardsService();
        Assert.That(service.CanDrop(state, PlayerSeat.West), Is.False);
        _simulation.PlayCard(state, PlayerSeat.North, state.GetPlayer(PlayerSeat.North).Hand[0]);
        Assert.That(service.CanDrop(state, PlayerSeat.West), Is.False);

        var firstTrick = CreateState(ContractType.NoTrump,
            [new(Suit.Hearts, Rank.Ace)], [new(Suit.Hearts, Rank.Seven)],
            [new(Suit.Hearts, Rank.Eight)], [new(Suit.Hearts, Rank.Nine)], false);
        Assert.That(service.CanDrop(firstTrick, PlayerSeat.North), Is.False);
    }

    [TestCase(ContractType.Hearts)]
    [TestCase(ContractType.AllTrump)]
    public void PendingBeloteBlocksDropButDeclaredBeloteDoesNot(ContractType contract)
    {
        var state = CreateState(contract,
            [new(Suit.Hearts, Rank.King), new(Suit.Hearts, Rank.Queen)],
            [new(Suit.Clubs, Rank.Seven), new(Suit.Clubs, Rank.Eight)],
            [new(Suit.Clubs, Rank.Nine), new(Suit.Clubs, Rank.Ten)],
            [new(Suit.Clubs, Rank.Jack), new(Suit.Clubs, Rank.Queen)]);
        var guard = new DropAnnouncementGuard();
        Assert.That(guard.CanAutomaticallyFinish(state), Is.False);
        state.RecordBeloteDeclaration(new BeloteDeclaration(PlayerSeat.North, Suit.Hearts));
        Assert.That(guard.CanAutomaticallyFinish(state), Is.True);
    }

    [Test]
    public void DropRequiresMoreThanOneCardEvenWithAnUnbeatableTrump()
    {
        var state = CreateState(ContractType.Hearts,
            [new(Suit.Hearts, Rank.King)], [new(Suit.Clubs, Rank.Seven)],
            [new(Suit.Clubs, Rank.Eight)], [new(Suit.Clubs, Rank.Nine)]);

        Assert.That(new DropCardsService().CanDrop(state, PlayerSeat.North), Is.False);
    }

    [Test]
    public void NoTrumpKingQueenPairDoesNotRequireBelote()
    {
        var state = CreateState(ContractType.NoTrump,
            [new(Suit.Hearts, Rank.King), new(Suit.Hearts, Rank.Queen)],
            [new(Suit.Hearts, Rank.Seven), new(Suit.Clubs, Rank.Seven)],
            [new(Suit.Hearts, Rank.Eight), new(Suit.Clubs, Rank.Eight)],
            [new(Suit.Hearts, Rank.Nine), new(Suit.Clubs, Rank.Nine)]);

        Assert.That(new DropCardsService().CanDrop(state, PlayerSeat.North), Is.True);
    }

    internal static GameState WinningState(
        ContractType contract = ContractType.NoTrump, Rank strongest = Rank.Ace) =>
        CreateState(contract,
            [new(Suit.Hearts, strongest), new(Suit.Spades,
                contract == ContractType.Hearts ? Rank.Ace : strongest)],
            [new(Suit.Hearts, Rank.Seven), new(Suit.Spades, Rank.Seven)],
            [new(Suit.Hearts, Rank.Eight), new(Suit.Spades, Rank.Eight)],
            [new(Suit.Hearts, Rank.Ten), new(Suit.Spades, Rank.Ten)]);

    internal static GameState CreateState(ContractType contract,
        Card[] north, Card[] west, Card[] south, Card[] east, bool hasHistory = true)
    {
        var hands = new[] { north, west, south, east };
        var players = Enum.GetValues<PlayerSeat>().Select(seat =>
        {
            var player = new GamePlayer(Guid.NewGuid(), seat.ToString(), seat);
            foreach (var card in hands[(int)seat]) player.AddCard(card);
            return player;
        }).ToArray();
        var state = new GameState(players, PlayerSeat.East, [])
        {
            Phase = GamePhase.Playing,
            Contract = contract,
            ContractOwnerSeat = PlayerSeat.North,
            CurrentPlayerSeat = PlayerSeat.North
        };
        if (hasHistory)
        {
            var used = hands.SelectMany(hand => hand).ToHashSet();
            var history = Enum.GetValues<Suit>().SelectMany(suit =>
                Enum.GetValues<Rank>().Select(rank => new Card(suit, rank)))
                .Where(card => !used.Contains(card)).Take(4).ToArray();
            var trick = new Trick(PlayerSeat.North);
            foreach (var seat in Enum.GetValues<PlayerSeat>())
                trick.AddPlay(new PlayedCard(seat, history[(int)seat]));
            state.CurrentTrick = trick;
            state.ArchiveCurrentTrick(trick);
        }
        return state;
    }

    private sealed class CountingSimulation : IDropSimulation
    {
        private readonly DropSimulation _inner = new();
        public int CloneCount { get; private set; }
        public GameState Clone(GameState state) { CloneCount++; return _inner.Clone(state); }
        public IReadOnlyList<Card> GetLegalCards(GameState state, PlayerSeat seat) =>
            _inner.GetLegalCards(state, seat);
        public void PlayCard(GameState state, PlayerSeat seat, Card card) =>
            _inner.PlayCard(state, seat, card);
        public string GetPositionKey(GameState state) => _inner.GetPositionKey(state);
    }
}
