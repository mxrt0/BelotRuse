namespace BelotRuse.Api.Rooms;

/// <summary>Who wants to play again after a finished match: the seats that agreed, out of how many people.</summary>
public sealed record RematchView(IReadOnlyList<string> Agreed, int Needed)
{
    /// <summary>How long the offer still stands; null when it stays open.</summary>
    public double? SecondsLeft { get; init; }
    /// <summary>The host has waited long enough to start without whoever has not answered.</summary>
    public bool CanStartWithout { get; init; }
}

/// <summary>
/// One table's votes for a rematch. The match starts again once everyone who counts has agreed. Bots always agree, and
/// a person counts until they leave or have been offline for <see cref="Away"/>, so nobody is entered into a match they
/// are not there for.
/// </summary>
internal sealed class RematchVotes
{
    public static readonly TimeSpan Away = TimeSpan.FromSeconds(30);
    /// <summary>How long strangers from a quick game have to agree.</summary>
    public static readonly TimeSpan QuickOffer = TimeSpan.FromSeconds(30);
    /// <summary>How long a host waits for the others before starting without them.</summary>
    public static readonly TimeSpan HostWaits = TimeSpan.FromSeconds(20);
    public const string NotFinished = "Играта още не е приключила.";
    public const string NotHere = "За тази игра няма реванш.";

    private readonly HashSet<string> _agreed = [];
    private int _needed = -1;
    private DateTimeOffset? _openedAt;
    private bool _quick;
    private bool _closed;
    private bool _couldStart;

    public static bool Counts(bool isBot, bool connected, DateTimeOffset? disconnectedAt, DateTimeOffset now) =>
        !isBot && (connected || now - disconnectedAt < Away);

    public void Agree(string seat) => _agreed.Add(seat);
    public void Remove(string seat) => _agreed.Remove(seat);
    public void Clear() { _agreed.Clear(); _needed = -1; _openedAt = null; _closed = _couldStart = false; }

    /// <summary>Starts the clock the first time the finished match is looked at.</summary>
    public void Open(DateTimeOffset at, bool quick)
    {
        _openedAt ??= at;
        _quick = quick;
    }

    /// <summary>False once a quick game's time is up. Someone alone with bots keeps nobody waiting, so their offer stays.</summary>
    public bool Offered(IReadOnlyCollection<string> people, DateTimeOffset now) =>
        !_quick || people.Count < 2 || now < _openedAt + QuickOffer;

    public bool Ready(IReadOnlyCollection<string> people) => people.Count > 0 && people.All(_agreed.Contains);

    public bool HasAgreed(string seat) => _agreed.Contains(seat);

    public bool CanStartWithout(IReadOnlyCollection<string> people, DateTimeOffset now) =>
        !_quick && people.Count > 1 && now >= _openedAt + HostWaits && !Ready(people);

    /// <summary>
    /// Call every tick. True when the table has to be told: the number of people changed, a quick game's offer ran out
    /// (its votes are dropped, so a later departure cannot start a match nobody expects), or the host may now go ahead.
    /// </summary>
    public bool Changed(IReadOnlyCollection<string> people, DateTimeOffset now)
    {
        var closed = !Offered(people, now);
        var canStart = CanStartWithout(people, now);
        if (closed) _agreed.Clear();
        var changed = CountChanged(people) | closed != _closed | canStart != _couldStart;
        (_closed, _couldStart) = (closed, canStart);
        return changed;
    }

    private bool CountChanged(IReadOnlyCollection<string> people)
    {
        var changed = _needed >= 0 && _needed != people.Count;
        _needed = people.Count;
        return changed;
    }

    public RematchView View(IReadOnlyCollection<string> people, DateTimeOffset now) => new([.. people.Where(_agreed.Contains)], people.Count)
    {
        SecondsLeft = _quick && people.Count > 1 ? Math.Max(0, (_openedAt!.Value + QuickOffer - now).TotalSeconds) : null,
        CanStartWithout = CanStartWithout(people, now)
    };
}
