namespace BelotRuse.Api.Rooms;

/// <summary>Picks the next quick-match table from a queue: players in queue order who are not kept apart (a block, a different cup).</summary>
public static class QuickGroups
{
    public static IReadOnlyList<int> Pick<T>(IReadOnlyList<T> queue, int seats, Func<T, T, bool> apart)
    {
        // A full table anywhere in the queue goes first, so one player who can't sit with the rest (another cup,
        // a block) never holds everyone else up. Otherwise the longest-waiting player's group, for bots once they've waited.
        var head = From(queue, 0, seats, apart);
        for (var start = 1; head.Count < seats && start < queue.Count; start++)
            if (From(queue, start, seats, apart) is { } group && group.Count == seats) return group;
        return head;
    }

    /// <summary>
    /// A full table anywhere goes first. Otherwise the first group, oldest first, that <paramref name="ready"/> lets start
    /// short-handed (given its longest-waiting entry and size); empty when none may start yet. A league player waiting
    /// for a second member never holds up the players behind them.
    /// </summary>
    public static IReadOnlyList<int> Pick<T>(IReadOnlyList<T> queue, int seats, Func<T, T, bool> apart, Func<T, int, bool> ready)
    {
        var groups = Enumerable.Range(0, queue.Count).Select(start => From(queue, start, seats, apart)).ToList();
        if (groups.FirstOrDefault(group => group.Count == seats) is { } full) return full;
        return groups.FirstOrDefault(group => ready(queue[group[0]], group.Count)) ?? [];
    }

    private static List<int> From<T>(IReadOnlyList<T> queue, int start, int seats, Func<T, T, bool> apart)
    {
        var picked = new List<int>();
        for (var index = start; index < queue.Count && picked.Count < seats; index++)
            if (picked.All(other => !apart(queue[other], queue[index]))) picked.Add(index);
        return picked;
    }

    /// <summary>Takes the picked entries out of the queue, keeping the rest in order.</summary>
    public static List<T> Take<T>(List<T> queue, IReadOnlyList<int> picked)
    {
        var group = picked.Select(index => queue[index]).ToList();
        foreach (var index in picked.OrderDescending()) queue.RemoveAt(index);
        return group;
    }
}
