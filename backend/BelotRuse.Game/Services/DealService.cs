using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;

namespace BelotRoom.Game.Services;

public sealed class DealService
{
    public GameState CreateInitialDeal(
        IEnumerable<GamePlayer> players,
        PlayerSeat dealerSeat)
    {
        ArgumentNullException.ThrowIfNull(players);

        if (!Enum.IsDefined(dealerSeat))
        {
            throw new ArgumentOutOfRangeException(nameof(dealerSeat));
        }

        var playerList = players.ToList();

        if (playerList.Count != 4)
        {
            throw new ArgumentException(
                "A belot game requires exactly four players.",
                nameof(players));
        }

        if (playerList.Select(player => player.Id).Distinct().Count() != 4)
        {
            throw new ArgumentException(
                "Every player must have a unique ID.",
                nameof(players));
        }

        if (playerList.Select(player => player.Seat).Distinct().Count() != 4)
        {
            throw new ArgumentException(
                "Every player must occupy a different seat.",
                nameof(players));
        }

        if (playerList.Any(player => player.Hand.Count != 0))
        {
            throw new ArgumentException(
                "Players must have empty hands before a new deal.",
                nameof(players));
        }

        var state = new GameState(
            playerList,
            dealerSeat,
            DeckFactory.CreateShuffledDeck());

        DealCardsToPlayers(state, dealerSeat, 3);
        DealCardsToPlayers(state, dealerSeat, 2);

        state.Phase = GamePhase.Bidding;

        return state;
    }

    public void CompleteBiddingAndDealRemaining(
    GameState state,
    ContractType contract)
    {
        ArgumentNullException.ThrowIfNull(state);

        if (state.Phase != GamePhase.Bidding)
        {
            throw new InvalidOperationException(
                "The game must be in the bidding phase.");
        }

        if (state.Contract is not null)
        {
            throw new InvalidOperationException(
                "A contract has already been selected.");
        }

        if (!Enum.IsDefined(contract))
        {
            throw new ArgumentOutOfRangeException(nameof(contract));
        }

        if (state.UndealtCardCount != 12 ||
            state.Players.Any(player => player.Hand.Count != 5))
        {
            throw new InvalidOperationException(
                "The initial deal is not in a valid state.");
        }

        state.Contract = contract;
        state.ContractOwnerSeat = state.HighestBidderSeat;
        state.Phase = GamePhase.Dealing;

        DealCardsToPlayers(state, state.DealerSeat, 3);

        state.CurrentPlayerSeat = state.DealerSeat.NextCounterClockwise();
        state.Phase = GamePhase.Playing;
    }

    private static void DealCardsToPlayers(
        GameState state,
        PlayerSeat dealerSeat,
        int cardsPerPlayer)
    {
        var currentSeat = dealerSeat.NextCounterClockwise();

        for (var i = 0; i < 4; i++)
        {
            var player = state.GetPlayer(currentSeat);

            for (var j = 0; j < cardsPerPlayer; j++)
            {
                player.AddCard(state.DrawNextCard());
            }

            currentSeat = currentSeat.NextCounterClockwise();
        }
    }
}