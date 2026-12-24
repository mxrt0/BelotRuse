using System.Net;
using System.Net.Sockets;

namespace BelotRuse.Api.Rooms;

/// <summary>
/// Reads a visitor's real address from the header a trusted proxy sets (ReverseProxy:ClientIpHeader). Render's proxy is
/// Cloudflare, which refuses requests that bring their own CF-Connecting-IP, while a made-up X-Forwarded-For gets through.
/// Null when no header is configured or sent: behind a proxy the connection's own address belongs to everyone.
/// </summary>
public sealed class ClientAddress(string? header)
{
    public string? Of(HttpContext? context) =>
        header is { Length: > 0 } && context?.Request.Headers[header] is [{ } value] ? Key(value) : null;

    /// <summary>One key per home: an IPv6 household has a whole /64 of addresses.</summary>
    public static string? Key(string value)
    {
        if (!IPAddress.TryParse(value.Trim(), out var address)) return null;
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        if (address.AddressFamily != AddressFamily.InterNetworkV6) return address.ToString();
        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return new IPAddress(bytes) + "/64";
    }
}

/// <summary>
/// Keeps one address from filling the server with rooms, across all three games. The numbers leave room for a family or
/// a mobile network behind one address. Quick match makes its own rooms and isn't limited. Addresses stay in memory only.
/// </summary>
public sealed class RoomQuota(TimeProvider time)
{
    public const int MaxOpen = 10;
    public const int MaxCreated = 10;
    public static readonly TimeSpan CreatedWindow = TimeSpan.FromMinutes(10);
    public const string TooManyOpen = "Имаш твърде много отворени маси. Затвори някоя и опитай пак.";
    public const string TooManyCreated = "Създаде много маси за кратко време. Опитай пак след няколко минути.";

    private readonly Lock _lock = new();
    private readonly Dictionary<string, int> _open = [];
    private readonly Dictionary<string, List<DateTimeOffset>> _created = [];
    private readonly Dictionary<(string Game, string Code), string> _rooms = [];

    /// <summary>
    /// Creates a room within the address's limits, or throws. The place is taken before <paramref name="create"/> runs,
    /// outside this lock: rooms report their removal under their own lock, so holding both could deadlock.
    /// </summary>
    public T Create<T>(string? address, string game, Func<T> create, Func<T, string> codeOf)
    {
        if (address is null) return create();
        Take(address);
        T room;
        try { room = create(); }
        catch
        {
            lock (_lock) Release(address);
            throw;
        }
        lock (_lock)
        {
            _rooms[(game, codeOf(room))] = address;
            _created.TryAdd(address, []);
            _created[address].Add(time.GetUtcNow());
        }
        return room;
    }

    /// <summary>A room is gone; its creator may open another.</summary>
    public void Removed(string game, string code)
    {
        lock (_lock)
            if (_rooms.Remove((game, code), out var address)) Release(address);
    }

    private void Take(string address)
    {
        lock (_lock)
        {
            // Forget addresses whose window has passed, so the list never grows with old visitors.
            var since = time.GetUtcNow() - CreatedWindow;
            foreach (var (key, times) in _created.ToArray())
                if (times.RemoveAll(at => at <= since) > 0 && times.Count == 0) _created.Remove(key);

            if (_open.GetValueOrDefault(address) >= MaxOpen) throw new InvalidOperationException(TooManyOpen);
            if (_created.GetValueOrDefault(address)?.Count >= MaxCreated) throw new InvalidOperationException(TooManyCreated);
            _open[address] = _open.GetValueOrDefault(address) + 1;
        }
    }

    private void Release(string address)
    {
        if (_open.GetValueOrDefault(address) is > 1 and var count) _open[address] = count - 1;
        else _open.Remove(address);
    }
}
