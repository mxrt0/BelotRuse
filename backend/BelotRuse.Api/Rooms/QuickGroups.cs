namespace BelotRuse.Api.Rooms;

/// <summary>Picks the next quick-match table from a queue: the oldest player, then each next one who has no block with anyone picked.</summary>
public static class QuickGroups
{
    public static IReadOnlyList<int> Pick<T>(IReadOnlyList<T> queue, int seats, Func<T, T, bool> apart)
    {
        var picked = new List<int>();
        for (var index = 0; index < queue.Count && picked.Count < seats; index++)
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
