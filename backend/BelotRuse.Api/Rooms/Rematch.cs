namespace BelotRuse.Api.Rooms;

/// <summary>Who wants to play again after a finished match: the seats that agreed, out of how many people.</summary>
public sealed record RematchView(IReadOnlyList<string> Agreed, int Needed);

/// <summary>
/// One table's votes for a rematch. The match starts again once everyone who counts has agreed. Bots always agree, and
/// a person counts until they leave or have been offline for <see cref="Away"/>, so nobody is entered into a match they
/// are not there for.
/// </summary>
internal sealed class RematchVotes
{
    public static readonly TimeSpan Away = TimeSpan.FromSeconds(30);
    public const string NotFinished = "Играта още не е приключила.";
    public const string NotHere = "За тази игра няма реванш.";

    private readonly HashSet<string> _agreed = [];
    private int _needed = -1;

    public static bool Counts(bool isBot, bool connected, DateTimeOffset? disconnectedAt, DateTimeOffset now) =>
        !isBot && (connected || now - disconnectedAt < Away);

    public void Agree(string seat) => _agreed.Add(seat);
    public void Remove(string seat) => _agreed.Remove(seat);
    public void Clear() { _agreed.Clear(); _needed = -1; }

    public bool Ready(IReadOnlyCollection<string> people) => people.Count > 0 && people.All(_agreed.Contains);

    /// <summary>True when the number of people changed since the last look, so the table has to be told.</summary>
    public bool CountChanged(IReadOnlyCollection<string> people)
    {
        var changed = _needed >= 0 && _needed != people.Count;
        _needed = people.Count;
        return changed;
    }

    public RematchView View(IReadOnlyCollection<string> people) => new([.. people.Where(_agreed.Contains)], people.Count);
}
