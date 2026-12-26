using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;

namespace BelotRuse.Api.Rooms;

public sealed partial class RoomManager
{
    // Votes for playing the finished match again; gone with the match (RemoveGameLocked).
    private readonly Dictionary<string, RematchVotes> _rematches = [];

    /// <summary>Agrees to play again with the same people and rules. The new match starts once everyone here has agreed.</summary>
    public RoomSnapshot Rematch(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            if (!MatchIsOver(code)) throw new InvalidOperationException(RematchVotes.NotFinished);
            // Cup and league points come only from the queue, never from the same people agreeing to go on.
            if (_cupRooms.ContainsKey(code)) throw new InvalidOperationException(RematchVotes.NotHere);
            if (_dropReveals.TryGetValue(code, out var reveal) && _time.GetUtcNow() < reveal.EndsAtUtc)
                throw new InvalidOperationException(RematchVotes.NotFinished);

            VotesLocked(code).Agree(_rooms[code].Single(player => player.ConnectionId == connectionId).Seat.ToString());
            if (!TryRematchLocked(code)) IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    private bool MatchIsOver(string code) => _scoreboards.TryGetValue(code, out var scoreboard) && scoreboard.Winner is not null;

    private RematchVotes VotesLocked(string code)
    {
        if (!_rematches.TryGetValue(code, out var votes)) _rematches[code] = votes = new RematchVotes();
        return votes;
    }

    private string[] RematchPeople(string code) => _rooms[code]
        .Where(player => RematchVotes.Counts(player.IsBot, player.IsConnected, player.DisconnectedAt, _time.GetUtcNow()))
        .Select(player => player.Seat.ToString()).ToArray();

    private RematchView? RematchViewLocked(string code) =>
        MatchIsOver(code) && !_cupRooms.ContainsKey(code) ? VotesLocked(code).View(RematchPeople(code)) : null;

    private bool TryRematchLocked(string code)
    {
        var people = RematchPeople(code);
        if (!VotesLocked(code).Ready(people)) return false;

        // Someone who has been gone too long gives up the seat, as if they had left.
        var players = _rooms[code];
        for (var index = 0; index < players.Count; index++)
            if (!players[index].IsBot && !people.Contains(players[index].Seat.ToString())) players[index] = CreateBot(players[index].Seat);
        if (!players.Any(player => player.IsHost))
        {
            var next = players.FindIndex(player => !player.IsBot && player.IsConnected);
            if (next < 0) next = players.FindIndex(player => !player.IsBot);
            players[next] = players[next] with { IsHost = true };
        }

        // The deal goes round the table from where the last match ended.
        var dealer = _games[code].DealerSeat.NextCounterClockwise();
        RemoveGameLocked(code);
        StartGameLocked(code, dealer);
        return true;
    }

    /// <summary>Starts rematches that only waited for someone who has left or gone offline. Returns the rooms that changed.</summary>
    private List<string> ProcessRematchesLocked()
    {
        var changed = new List<string>();
        foreach (var code in _scoreboards.Where(pair => pair.Value.Winner is not null).Select(pair => pair.Key).ToArray())
        {
            if (_cupRooms.ContainsKey(code)) continue;
            try
            {
                if (TryRematchLocked(code)) changed.Add(code);
                else if (VotesLocked(code).CountChanged(RematchPeople(code)))
                {
                    IncrementVersion(code);
                    changed.Add(code);
                }
            }
            catch (Exception error) { _logger?.LogError(error, "Could not start a rematch in Belote room {Code}.", code); }
        }
        return changed;
    }
}
