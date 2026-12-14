using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;

namespace BelotRuse.Game.Announcements;

public sealed class AnnouncementService
{
    public AnnouncementClaim DeclareSequence(
        GameState state,
        PlayerSeat seat,
        Suit suit,
        Rank startingRank)
    {
        EnsureDeclarationWindow(state, seat);

        var player = GetPlayer(state, seat);
        var ranks = Enum.GetValues<Rank>();
        var startIndex = Array.IndexOf(ranks, startingRank);

        if (startIndex < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(startingRank));
        }

        // A declaration must start at the beginning of the run.
        // For example, if the player holds 7, 8, 9, 10, they cannot
        // announce only 8, 9, 10 as a tierce.
        if (startIndex > 0 &&
            player.Hand.Contains(new Card(suit, ranks[startIndex - 1])))
        {
            throw new InvalidOperationException(
                "Declare the whole consecutive sequence, not a subset.");
        }

        var cards = new List<Card>();

        for (var i = startIndex; i < ranks.Length; i++)
        {
            var card = new Card(suit, ranks[i]);

            if (!player.Hand.Contains(card))
            {
                break;
            }

            cards.Add(card);
        }

        if (cards.Count < 3)
        {
            throw new InvalidOperationException(
                "A sequence must contain at least three consecutive cards.");
        }

        var points = cards.Count switch
        {
            3 => 20,
            4 => 50,
            _ => 100
        };

        EnsureCardsNotAlreadyDeclared(state, seat, cards);

        var claim = new AnnouncementClaim(
            Seat: seat,
            Kind: AnnouncementKind.Sequence,
            Cards: cards.AsReadOnly(),
            Points: points);

        state.RecordAnnouncement(claim);

        return claim;
    }

    public AnnouncementClaim DeclareFourOfAKind(
        GameState state,
        PlayerSeat seat,
        Rank rank)
    {
        // In No Trump only four aces may be declared (Ruse rule: worth 400 at scoring).
        EnsureDeclarationWindow(state, seat, fourAces: rank == Rank.Ace && FourAcesCount(state));

        if (rank is Rank.Seven or Rank.Eight)
        {
            throw new InvalidOperationException(
                "Sevens and eights cannot form a scoring four-of-a-kind.");
        }

        if (!Enum.IsDefined(rank))
        {
            throw new ArgumentOutOfRangeException(nameof(rank));
        }

        var player = GetPlayer(state, seat);

        var cards = Enum.GetValues<Suit>()
            .Select(suit => new Card(suit, rank))
            .ToArray();

        if (!cards.All(player.Hand.Contains))
        {
            throw new InvalidOperationException(
                "You do not hold all four cards of that rank.");
        }

        var points = FourOfAKindPoints(rank, state.Contract!.Value);

        EnsureCardsNotAlreadyDeclared(state, seat, cards);

        var claim = new AnnouncementClaim(
            Seat: seat,
            Kind: AnnouncementKind.FourOfAKind,
            Cards: Array.AsReadOnly(cards),
            Points: points);

        state.RecordAnnouncement(claim);

        return claim;
    }

    public bool CanDeclareBelote(GameState state, PlayerSeat seat, Card card)
    {
        try
        {
            ValidateBeloteDeclaration(state, seat, card);
            return true;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }

    // Called by TrickService when the player submits a card with
    // announceBelote: true. It validates but doesn't record yet.
    public BeloteDeclaration ValidateBeloteDeclaration(
        GameState state,
        PlayerSeat seat,
        Card card)
    {
        if (state.Phase != GamePhase.Playing)
        {
            throw new InvalidOperationException(
                "Belote can only be announced during play.");
        }

        if (state.CurrentPlayerSeat != seat)
        {
            throw new InvalidOperationException(
                "It is not this player's turn.");
        }

        var contract = state.Contract
            ?? throw new InvalidOperationException(
                "The deal has no contract.");

        if (contract == ContractType.NoTrump)
        {
            throw new InvalidOperationException(
                "Belote cannot be announced in No Trump.");
        }

        if (card.Rank is not (Rank.King or Rank.Queen))
        {
            throw new InvalidOperationException(
                "Belote must be announced by playing its King or Queen.");
        }

        var isTrump = contract == ContractType.AllTrump ||
                      CardRules.GetTrumpSuit(contract) == card.Suit;

        if (!isTrump)
        {
            throw new InvalidOperationException(
                "That card is not a trump card in this contract.");
        }

        var player = GetPlayer(state, seat);

        var queen = new Card(card.Suit, Rank.Queen);
        var king = new Card(card.Suit, Rank.King);

        // Both must still be in the player's hand: this ensures the
        // played card is the first of the King-Queen pair.
        if (!player.Hand.Contains(queen) ||
            !player.Hand.Contains(king))
        {
            throw new InvalidOperationException(
                "You must still hold both the King and Queen of trump.");
        }

        if (state.BeloteDeclarations.Any(
                declaration =>
                    declaration.Seat == seat &&
                    declaration.Suit == card.Suit))
        {
            throw new InvalidOperationException(
                "Belote has already been announced for this suit.");
        }

        var plays = state.CurrentTrick?.Plays;

        // Belote's first card may be led, follow the requested suit,
        // or be used to trump when playing a suit contract.
        if (plays is null || plays.Count == 0)
        {
            return new BeloteDeclaration(seat, card.Suit);
        }

        var leadSuit = plays[0].Card.Suit;

        if (leadSuit == card.Suit)
        {
            return new BeloteDeclaration(seat, card.Suit);
        }

        var holdsLeadSuit = player.Hand.Any(
            heldCard => heldCard.Suit == leadSuit);

        var isRuffInSuitContract =
            contract != ContractType.AllTrump &&
            !holdsLeadSuit;

        if (isRuffInSuitContract)
        {
            return new BeloteDeclaration(seat, card.Suit);
        }

        throw new InvalidOperationException(
            "Belote cannot be announced on this play.");
    }

    public IReadOnlyList<ScoreBonus> GetScoringBonuses(GameState state)
    {
        if (state.Phase != GamePhase.Scoring)
        {
            throw new InvalidOperationException(
                "Announcements can be resolved after the deal is complete.");
        }

        var contract = state.Contract
            ?? throw new InvalidOperationException(
                "The deal has no contract.");

        return ResolveScoringBonuses(
            contract,
            state.AnnouncementClaims,
            state.BeloteDeclarations);
    }

    public IReadOnlyList<AvailableAnnouncement> GetAvailableAnnouncements(
    GameState state,
    PlayerSeat seat)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Playing ||
            state.CurrentPlayerSeat != seat ||
            state.Contract is not { } contract)
        {
            return [];
        }

        // No Trump has no sequences, and only four aces can be declared.
        var noTrump = contract == ContractType.NoTrump;

        // The declaration window closes after the player
        // has played their first card of this deal.
        bool alreadyPlayed =
            state.CompletedTricks.Any(trick =>
                trick.Plays.Any(play => play.Seat == seat)) ||
            (state.CurrentTrick?.Plays.Any(
                play => play.Seat == seat) ?? false);

        if (alreadyPlayed)
        {
            return [];
        }

        var player = state.Players.Single(p => p.Seat == seat);
        var hand = player.Hand;

        // Avoid suggesting combinations that reuse cards
        // from claims this player has already registered.
        var claimedCards = state.AnnouncementClaims
            .Where(claim => claim.Seat == seat)
            .SelectMany(claim => claim.Cards)
            .ToHashSet();

        var available = hand
            .Where(card => !claimedCards.Contains(card))
            .ToHashSet();

        var result = new List<AvailableAnnouncement>();

        // Sequences: three or more consecutive ranks in a suit.
        foreach (var suit in noTrump ? Array.Empty<Suit>() : Enum.GetValues<Suit>())
        {
            var run = new List<Card>();

            for (int i = 0; i < SequenceRanks.Length; i++)
            {
                var card = new Card(suit, SequenceRanks[i]);

                if (available.Contains(card))
                {
                    run.Add(card);
                }
                else
                {
                    AddSequenceIfValid(run, suit, result);
                    run.Clear();
                }
            }

            AddSequenceIfValid(run, suit, result);
        }

        // Four-of-a-kind combinations.
        foreach (var rank in Enum.GetValues<Rank>())
        {
            if (rank is Rank.Seven or Rank.Eight || noTrump && (rank != Rank.Ace || !FourAcesCount(state)))
            {
                continue;
            }

            var cards = Enum.GetValues<Suit>()
                .Select(suit => new Card(suit, rank))
                .ToArray();

            if (!cards.All(available.Contains))
            {
                continue;
            }

            var points = FourOfAKindPoints(rank, contract);

            result.Add(new AvailableAnnouncement(
                AnnouncementKind.FourOfAKind,
                Suit: null,
                StartingRank: null,
                Rank: rank,
                Points: points,
                Cards: cards));
        }

        return result
            .OrderByDescending(item => item.Points)
            .ToArray();
    }

    internal static IReadOnlyList<ScoreBonus> ResolveScoringBonuses(
        ContractType contract,
        IReadOnlyCollection<AnnouncementClaim> claims,
        IReadOnlyCollection<BeloteDeclaration> belotes)
    {
        var bonuses = new List<ScoreBonus>();

        // No Trump has no sequences or belote. A declared carré of aces is
        // only a call: its 400 comes from RuseScoringRules, declared or not.
        if (contract == ContractType.NoTrump)
        {
            return bonuses;
        }

        var sequences = claims
            .Where(claim => claim.Kind == AnnouncementKind.Sequence)
            .ToArray();

        var sequenceWinner = GetWinningTeam(
            sequences,
            CompareSequences);

        if (sequenceWinner is { } winningSequenceTeam)
        {
            // The team with the strongest sequence gets all its
            // declared sequence bonuses, not only its strongest one.
            foreach (var claim in sequences.Where(
                         claim => claim.Seat.GetTeam() == winningSequenceTeam))
            {
                bonuses.Add(new ScoreBonus(
                    Code: $"sequence:{claim.Seat}:{claim.Cards[0].Suit}:{claim.Cards[0].Rank}",
                    AwardedToSeat: claim.Seat,
                    Points: claim.Points) { Cards = claim.Cards });
            }
        }

        var fourOfAKinds = claims
            .Where(claim => claim.Kind == AnnouncementKind.FourOfAKind)
            .ToArray();

        var fourOfAKindWinner = GetWinningTeam(
            fourOfAKinds,
            (left, right) => CompareFourOfAKinds(left, right, contract));

        if (fourOfAKindWinner is { } winningFourKindTeam)
        {
            foreach (var claim in fourOfAKinds.Where(
                         claim => claim.Seat.GetTeam() == winningFourKindTeam))
            {
                bonuses.Add(new ScoreBonus(
                    Code: $"four-kind:{claim.Seat}:{claim.Cards[0].Rank}",
                    AwardedToSeat: claim.Seat,
                    Points: claim.Points) { Cards = claim.Cards });
            }
        }

        // Belotes do not compete with sequences or carrés.
        foreach (var belote in belotes)
        {
            bonuses.Add(new ScoreBonus(
                Code: $"belote:{belote.Seat}:{belote.Suit}",
                AwardedToSeat: belote.Seat,
                Points: 20) { Cards = [new Card(belote.Suit, Rank.Queen), new Card(belote.Suit, Rank.King)] });
        }

        return bonuses;
    }

    // Four aces in No Trump are a Ruse rule; Classic tables have no declarations in No Trump.
    private static bool FourAcesCount(GameState state) =>
        RuleSets.Options(state.RuleSet).FourAcesInNoTrump;

    private static int FourOfAKindPoints(Rank rank, ContractType contract) => rank switch
    {
        Rank.Ace when contract == ContractType.NoTrump => 400,
        Rank.Jack => 200,
        Rank.Nine => 150,
        _ => 100
    };

    private static void EnsureDeclarationWindow(
        GameState state,
        PlayerSeat seat,
        bool fourAces = false)
    {
        if (state.Phase != GamePhase.Playing)
        {
            throw new InvalidOperationException(
                "Declarations can only be made during play.");
        }

        if (state.CurrentPlayerSeat != seat)
        {
            throw new InvalidOperationException(
                "It is not this player's turn.");
        }

        var contract = state.Contract
            ?? throw new InvalidOperationException(
                "The deal has no contract.");

        if (contract == ContractType.NoTrump && !fourAces)
        {
            throw new InvalidOperationException(
                "In No Trump only four aces can be declared.");
        }

        if (HasPlayedCard(state, seat))
        {
            throw new InvalidOperationException(
                "Declarations must be made before your first card of the deal.");
        }
    }

    private static bool HasPlayedCard(GameState state, PlayerSeat seat)
    {
        if (state.CompletedTricks.Any(
                trick => trick.Plays.Any(play => play.Seat == seat)))
        {
            return true;
        }

        return state.CurrentTrick?.Plays.Any(
            play => play.Seat == seat) ?? false;
    }

    private static GamePlayer GetPlayer(GameState state, PlayerSeat seat)
    {
        return state.Players.SingleOrDefault(player => player.Seat == seat)
            ?? throw new InvalidOperationException(
                $"No player occupies seat {seat}.");
    }

    private static void EnsureCardsNotAlreadyDeclared(
        GameState state,
        PlayerSeat seat,
        IEnumerable<Card> cards)
    {
        var cardSet = cards.ToHashSet();

        var overlap = state.AnnouncementClaims.Any(
            existing =>
                existing.Seat == seat &&
                existing.Cards.Any(card => cardSet.Contains(card)));

        if (overlap)
        {
            throw new InvalidOperationException(
                "A card cannot be reused in another declaration.");
        }
    }

    private static int CompareSequences(
        AnnouncementClaim left,
        AnnouncementClaim right)
    {
        // Five or more consecutive cards count as a quint.
        var leftLength = Math.Min(left.Cards.Count, 5);
        var rightLength = Math.Min(right.Cards.Count, 5);

        var lengthComparison = leftLength.CompareTo(rightLength);

        if (lengthComparison != 0)
        {
            return lengthComparison;
        }

        // For the same sequence length, the higher starting rank wins.
        return left.Cards[0].Rank.CompareTo(right.Cards[0].Rank);
    }

    private static int CompareFourOfAKinds(
        AnnouncementClaim left,
        AnnouncementClaim right,
        ContractType contract)
    {
        var pointsComparison = left.Points.CompareTo(right.Points);

        if (pointsComparison != 0)
        {
            return pointsComparison;
        }

        // For equal announcement values, use the rank's value as trump.
        var trumpSuit = contract == ContractType.AllTrump
            ? Suit.Clubs
            : CardRules.GetTrumpSuit(contract)!.Value;

        var leftRank = left.Cards[0].Rank;
        var rightRank = right.Cards[0].Rank;

        var leftValue = CardPointValues.GetPoints(
            new Card(trumpSuit, leftRank),
            contract);

        var rightValue = CardPointValues.GetPoints(
            new Card(trumpSuit, rightRank),
            contract);

        return leftValue.CompareTo(rightValue);
    }

    private static TeamId? GetWinningTeam(
        IReadOnlyCollection<AnnouncementClaim> claims,
        Func<AnnouncementClaim, AnnouncementClaim, int> compare)
    {
        var northSouth = FindStrongest(
            claims,
            TeamId.NorthSouth,
            compare);

        var westEast = FindStrongest(
            claims,
            TeamId.WestEast,
            compare);

        if (northSouth is null)
        {
            return westEast is null ? null : TeamId.WestEast;
        }

        if (westEast is null)
        {
            return TeamId.NorthSouth;
        }

        var result = compare(northSouth, westEast);

        return result switch
        {
            > 0 => TeamId.NorthSouth,
            < 0 => TeamId.WestEast,
            _ => null
        };
    }

    private static AnnouncementClaim? FindStrongest(
        IEnumerable<AnnouncementClaim> claims,
        TeamId team,
        Func<AnnouncementClaim, AnnouncementClaim, int> compare)
    {
        AnnouncementClaim? strongest = null;

        foreach (var claim in claims)
        {
            if (claim.Seat.GetTeam() != team)
            {
                continue;
            }

            if (strongest is null || compare(claim, strongest) > 0)
            {
                strongest = claim;
            }
        }

        return strongest;
    }

    private static readonly Rank[] SequenceRanks =
    [
        Rank.Seven,
    Rank.Eight,
    Rank.Nine,
    Rank.Ten,
    Rank.Jack,
    Rank.Queen,
    Rank.King,
    Rank.Ace
    ];

    private static void AddSequenceIfValid(
        List<Card> run,
        Suit suit,
        List<AvailableAnnouncement> result)
    {
        if (run.Count < 3)
        {
            return;
        }

        int points = run.Count switch
        {
            3 => 20,
            4 => 50,
            _ => 100
        };

        result.Add(new AvailableAnnouncement(
            AnnouncementKind.Sequence,
            Suit: suit,
            StartingRank: run[0].Rank,
            Rank: null,
            Points: points,
            Cards: run.ToArray()));
    }
}
