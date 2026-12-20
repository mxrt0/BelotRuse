using System.Text;

namespace BelotRuse.Api.Rooms;

/// <summary>One line of table chat. The seat is the game's own seat key ("South" in Belote, "0" in Santase and poker).</summary>
public sealed record ChatMessage(long Id, string Seat, string Name, string Text, DateTimeOffset SentUtc);

/// <summary>
/// Text chat at a table, shared by all three games. Kept in memory only, apart from game state and snapshots:
/// the last <see cref="LogSize"/> messages per room, gone with the room. Seated players write (guests too);
/// spectators read. Text is cleaned, length-checked and run through the name filter.
/// </summary>
public sealed class TableChat(TimeProvider time)
{
    public const int MaxLength = 200;
    public const int LogSize = 50;
    public static readonly TimeSpan MinimumGap = TimeSpan.FromSeconds(1);
    public static readonly TimeSpan BurstWindow = TimeSpan.FromSeconds(30);
    public const int BurstLimit = 10;
    public const string SpectatorsRead = "Зрителите могат само да четат чата.";

    private sealed class RoomLog
    {
        public readonly Queue<ChatMessage> Messages = new();
        public readonly Dictionary<string, Queue<DateTimeOffset>> Sent = [];
    }

    private readonly Lock _lock = new();
    private readonly Dictionary<string, RoomLog> _rooms = [];
    private long _nextId;

    /// <summary>
    /// Trims, turns every run of whitespace (line breaks included) into one space and drops control and format
    /// characters. Returns an empty string when nothing is left.
    /// </summary>
    public static string Clean(string? text)
    {
        if (string.IsNullOrEmpty(text)) return "";
        var builder = new StringBuilder(text.Length);
        var space = false;
        foreach (var rune in text.EnumerateRunes())
        {
            if (Rune.IsWhiteSpace(rune)) { space = builder.Length > 0; continue; }
            var category = Rune.GetUnicodeCategory(rune);
            if (category is System.Globalization.UnicodeCategory.Control or System.Globalization.UnicodeCategory.Format
                or System.Globalization.UnicodeCategory.Surrogate or System.Globalization.UnicodeCategory.PrivateUse) continue;
            if (space) { builder.Append(' '); space = false; }
            builder.Append(rune.ToString());
        }
        return builder.ToString();
    }

    /// <summary>Checks and stores a message from a seated player. Throws with a message for the player when it is refused.</summary>
    public ChatMessage Post(string game, string code, string seat, string name, string? text)
    {
        var clean = Clean(text);
        if (clean.Length == 0) throw new InvalidOperationException("Съобщението е празно.");
        if (clean.Length > MaxLength) throw new InvalidOperationException($"Съобщението е до {MaxLength} знака.");
        if (NameFilter.IsOffensive(clean)) throw new InvalidOperationException("Моля, избери други думи.");

        lock (_lock)
        {
            var log = _rooms.TryGetValue(Key(game, code), out var found) ? found : _rooms[Key(game, code)] = new RoomLog();
            var now = time.GetUtcNow();
            var sent = log.Sent.TryGetValue(seat, out var times) ? times : log.Sent[seat] = new Queue<DateTimeOffset>();
            while (sent.Count > 0 && now - sent.Peek() >= BurstWindow) sent.Dequeue();
            if (sent.Count > 0 && now - sent.Last() < MinimumGap || sent.Count >= BurstLimit)
                throw new InvalidOperationException("Пишеш твърде бързо. Изчакай малко.");
            sent.Enqueue(now);

            var message = new ChatMessage(++_nextId, seat, name, clean, now);
            log.Messages.Enqueue(message);
            while (log.Messages.Count > LogSize) log.Messages.Dequeue();
            return message;
        }
    }

    /// <summary>The room's recent messages, oldest first.</summary>
    public IReadOnlyList<ChatMessage> Log(string game, string code)
    {
        lock (_lock) return _rooms.TryGetValue(Key(game, code), out var log) ? [.. log.Messages] : [];
    }

    /// <summary>Forgets a room's chat; called when the room is removed.</summary>
    public void Remove(string game, string code)
    {
        lock (_lock) _rooms.Remove(Key(game, code));
    }

    internal int RoomCount { get { lock (_lock) return _rooms.Count; } }

    private static string Key(string game, string code) => $"{game}:{code}";
}
