namespace BelotRuse.Api.Cups;

/// <summary>One weekly cup slot from configuration: which game, which day and time (Sofia time), and for how long.</summary>
public sealed class CupSlot
{
    public string Game { get; init; } = "belote";
    public DayOfWeek Day { get; init; } = DayOfWeek.Sunday;
    /// <summary>Every day instead of only on <see cref="Day"/> (for testing with test accounts).</summary>
    public bool Daily { get; init; }
    /// <summary>"HH:mm" in <see cref="CupOptions.TimeZone"/>.</summary>
    public string Start { get; init; } = "20:00";
    public int Minutes { get; init; } = 90;
}

/// <summary>The "Cups" configuration section.</summary>
public sealed class CupOptions
{
    public bool Enabled { get; init; } = true;
    public string TimeZone { get; init; } = "Europe/Sofia";
    /// <summary>Minutes after a cup closes before results are final: games that started in time may finish.</summary>
    public int FinishMinutes { get; init; } = 30;
    /// <summary>Configured slots; when empty, <see cref="DefaultSchedule"/>. (Binding appends to a pre-filled array, so it starts empty.)</summary>
    public CupSlot[]? Schedule { get; init; }

    public static readonly CupSlot[] DefaultSchedule =
    [
        new() { Game = "belote", Day = DayOfWeek.Sunday, Start = "20:00", Minutes = 90 },
        new() { Game = "santase", Day = DayOfWeek.Saturday, Start = "20:00", Minutes = 60 }
    ];

    public IReadOnlyList<CupSlot> Slots => Schedule is { Length: > 0 } slots ? slots : DefaultSchedule;
}

/// <summary>
/// One cup: a fixed window in which signed-in players' quick-match games score points. Its id is the game and the
/// local start date ("belote-2026-12-20"), so nothing about a cup has to be kept in memory or created in advance.
/// </summary>
public sealed record CupWindow(string Id, string Game, DateTimeOffset StartsAt, DateTimeOffset EndsAt)
{
    public bool IsOpen(DateTimeOffset now) => now >= StartsAt && now < EndsAt;

    /// <summary>People (not bots) a table needs before it may start: 1 for a cup, 2 for a league season.</summary>
    public int MinPeople { get; init; } = 1;
}

public sealed class CupSchedule(CupOptions options)
{
    public static readonly IReadOnlySet<string> Games = new HashSet<string>(StringComparer.Ordinal) { "belote", "santase" };

    private readonly TimeZoneInfo _zone = TimeZoneInfo.FindSystemTimeZoneById(options.TimeZone);

    public CupOptions Options => options;

    /// <summary>The cup open for this game right now, or null.</summary>
    public CupWindow? Open(string game, DateTimeOffset now) =>
        options.Enabled ? Windows(game, now.AddDays(-7), now.AddDays(1)).FirstOrDefault(window => window.IsOpen(now)) : null;

    /// <summary>The next cup for this game that hasn't started yet.</summary>
    public CupWindow? Next(string game, DateTimeOffset now) =>
        options.Enabled ? Windows(game, now, now.AddDays(15)).FirstOrDefault(window => window.StartsAt > now) : null;

    /// <summary>The most recent cup for this game that has closed.</summary>
    public CupWindow? Previous(string game, DateTimeOffset now) =>
        options.Enabled ? Windows(game, now.AddDays(-15), now).LastOrDefault(window => window.EndsAt <= now) : null;

    /// <summary>"20:00": a moment on the clock the schedule is written in.</summary>
    public string LocalTime(DateTimeOffset at) => TimeZoneInfo.ConvertTime(at, _zone).ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>Every cup window for a game that starts between two times, in order.</summary>
    public IEnumerable<CupWindow> Windows(string game, DateTimeOffset from, DateTimeOffset to)
    {
        var slots = options.Slots.Where(slot => slot.Game == game).ToArray();
        if (slots.Length == 0) yield break;
        var firstDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(from, _zone).DateTime).AddDays(-1);
        var lastDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(to, _zone).DateTime).AddDays(1);
        var windows = new List<CupWindow>();
        for (var day = firstDay; day <= lastDay; day = day.AddDays(1))
            foreach (var slot in slots.Where(slot => slot.Daily || slot.Day == day.DayOfWeek))
            {
                var local = day.ToDateTime(TimeOnly.ParseExact(slot.Start, "HH:mm"));
                var starts = new DateTimeOffset(local, _zone.GetUtcOffset(local)).ToUniversalTime();
                windows.Add(new CupWindow($"{game}-{day:yyyy-MM-dd}", game, starts, starts.AddMinutes(slot.Minutes)));
            }
        foreach (var window in windows.Where(window => window.StartsAt >= from && window.StartsAt <= to).OrderBy(window => window.StartsAt))
            yield return window;
    }

    /// <summary>The window a cup id names, if the schedule still has it (ids are checked before trusting them).</summary>
    public CupWindow? Find(string id)
    {
        var dash = id.IndexOf('-');
        if (dash <= 0 || !DateOnly.TryParseExact(id[(dash + 1)..], "yyyy-MM-dd", out var day)) return null;
        var game = id[..dash];
        var midnight = new DateTimeOffset(day.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
        return Windows(game, midnight.AddDays(-1), midnight.AddDays(2)).FirstOrDefault(window => window.Id == id);
    }
}

/// <summary>Points for one cup game: 2 for a win, 3 for a win straight after a win, nothing for a loss.</summary>
public static class CupScoring
{
    public const int Win = 2;
    public const int StreakWin = 3;

    public static (int Points, int Streak) After(bool won, int streak) =>
        won ? (streak > 0 ? StreakWin : Win, streak + 1) : (0, 0);

    /// <summary>Premium days for the top three, from PR 3's premium; recorded with the trophy until then.</summary>
    public static int PrizeDays(int place) => place switch { 1 => 30, 2 or 3 => 7, _ => 0 };
}
