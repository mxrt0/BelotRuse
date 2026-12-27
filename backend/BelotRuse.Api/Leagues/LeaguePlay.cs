using BelotRuse.Api.Billing;
using BelotRuse.Api.Cups;

namespace BelotRuse.Api.Leagues;

/// <summary>Checks a league game before queuing: the league exists, is for this game, the player is in it and the owner has premium.</summary>
public static class LeaguePlay
{
    public const string NotFound = "Няма такава лига.";
    public const string WrongGame = "Тази лига е за друга игра.";
    public const string NotMember = "Не си в тази лига.";
    public const string Paused = "Лигата е на пауза, докато собственикът ѝ поднови премиум.";
    public const string NoAccounts = "Лигите не са достъпни в момента.";

    /// <summary>The league's current season, or an error message to show.</summary>
    public static async Task<(CupWindow? Season, string? Error)> Season(IServiceProvider services, string? code, string game, Guid userId,
        CancellationToken cancel)
    {
        if (services.GetService<ILeagueStore>() is not { } store || services.GetService<IPremiumStore>() is not { } premium)
            return (null, NoAccounts);
        if (LeagueRules.Code(code) is not { } normalized || await store.Find(normalized, cancel) is not { } league) return (null, NotFound);
        if (league.Game != game) return (null, WrongGame);
        if (!await store.IsMember(league.Id, userId, cancel)) return (null, NotMember);
        var now = services.GetRequiredService<TimeProvider>().GetUtcNow();
        if (!await LeagueEndpoints.Active(league, premium, now, cancel)) return (null, Paused);
        return (services.GetRequiredService<LeagueSeasons>().Current(league, now), null);
    }
}
