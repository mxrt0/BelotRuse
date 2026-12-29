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
            if (!VotesLocked(code).Offered(RematchPeople(code), _time.GetUtcNow())) throw new InvalidOperationException(RematchVotes.NotHere);

            VotesLocked(code).Agree(_rooms[code].Single(player => player.ConnectionId == connectionId).Seat.ToString());
            if (!TryRematchLocked(code)) IncrementVersion(code);
            return GetSnapshotInternal(code);
        }
    }

    /// <summary>
    /// The host stops waiting: the match starts again with those who agreed. Bots take the other seats, and whoever
    /// had one but is still connected goes on watching.
    /// </summary>
    public RoomSnapshot StartWithout(string connectionId)
    {
        lock (_lock)
        {
            if (!_connectionRooms.TryGetValue(connectionId, out var code))
                throw new InvalidOperationException("You are not in a room.");
            var players = _rooms[code];
            var host = players.Single(player => player.ConnectionId == connectionId);
            if (!host.IsHost) throw new InvalidOperationException("Only the host can do this.");
            if (!MatchIsOver(code)) throw new InvalidOperationException(RematchVotes.NotFinished);
            var votes = VotesLocked(code);
            var people = RematchPeople(code);
            if (_cupRooms.ContainsKey(code) || !votes.CanStartWithout(people, _time.GetUtcNow()))
                throw new InvalidOperationException(RematchVotes.NotHere);

            votes.Agree(host.Seat.ToString());
            for (var index = 0; index < players.Count; index++)
            {
                var player = players[index];
                if (player.IsBot || votes.HasAgreed(player.Seat.ToString())) continue;
                if (_connectionRooms.Remove(player.ConnectionId)) _spectators[player.ConnectionId] = code;
                players[index] = CreateBot(player.Seat);
            }
            TryRematchLocked(code);
            return GetSnapshotInternal(code);
        }
    }

    private bool MatchIsOver(string code) => _scoreboards.TryGetValue(code, out var scoreboard) && scoreboard.Winner is not null;

    private RematchVotes VotesLocked(string code)
    {
        if (!_rematches.TryGetValue(code, out var votes)) _rematches[code] = votes = new RematchVotes();
        // Time spent looking at dropped hands doesn't count.
        var now = _time.GetUtcNow();
        votes.Open(_dropReveals.TryGetValue(code, out var reveal) && reveal.EndsAtUtc > now ? reveal.EndsAtUtc : now, _quickRooms.Contains(code));
        return votes;
    }

    private string[] RematchPeople(string code) => _rooms[code]
        .Where(player => RematchVotes.Counts(player.IsBot, player.IsConnected, player.DisconnectedAt, _time.GetUtcNow()))
        .Select(player => player.Seat.ToString()).ToArray();

    private RematchView? RematchViewLocked(string code)
    {
        if (!MatchIsOver(code) || _cupRooms.ContainsKey(code)) return null;
        var (votes, people, now) = (VotesLocked(code), RematchPeople(code), _time.GetUtcNow());
        return votes.Offered(people, now) ? votes.View(people, now) : null;
    }

    private bool TryRematchLocked(string code)
    {
        var people = RematchPeople(code);
        var votes = VotesLocked(code);
        if (!votes.Offered(people, _time.GetUtcNow()) || !votes.Ready(people)) return false;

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
                else if (VotesLocked(code).Changed(RematchPeople(code), _time.GetUtcNow()))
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
