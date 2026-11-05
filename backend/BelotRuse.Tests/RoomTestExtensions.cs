global using BelotRuse.Tests;
using BelotRuse.Api.Rooms;

namespace BelotRuse.Tests;

internal static class RoomTestExtensions
{
    public static IReadOnlyDictionary<string, GameSnapshot> StartGameAfterCut(this RoomManager rooms, string connection)
        => FinishCut(rooms, rooms.StartGame(connection));

    public static NextDealResult StartNextDealAfterCut(this RoomManager rooms, string connection)
    {
        var started = rooms.StartNextDeal(connection);
        var snapshots = FinishCut(rooms, started.PrivateSnapshots);
        return new NextDealResult(rooms.SyncRoom(snapshots.Keys.First()).Bidding!, snapshots);
    }

    private static IReadOnlyDictionary<string, GameSnapshot> FinishCut(RoomManager rooms,
        IReadOnlyDictionary<string, GameSnapshot> snapshots)
    {
        var cutter = snapshots.Single(pair => pair.Value.YourSeat == pair.Value.CurrentPlayerSeat);
        return rooms.CutDeck(cutter.Key, 16);
    }
}
