using BelotRuse.Api.Billing;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Hosting;
using BelotRuse.Api.Hubs;
using BelotRuse.Api.Monitoring;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Santase;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Social;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Scoring.Interfaces;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.HttpOverrides;
using System.Net;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

// Optional error reports and visit counts; both stay off without their settings.
var monitoring = MonitoringOptions.From(builder.Configuration);
builder.Services.AddSingleton(monitoring);
if (monitoring.ServerErrors)
{
    builder.WebHost.UseSentry(options =>
    {
        options.Dsn = monitoring.SentryDsn;
        // Player names, IP addresses and request bodies stay out of the reports.
        options.SendDefaultPii = false;
        options.MaxRequestBodySize = Sentry.Extensibility.RequestSize.None;
        options.TracesSampleRate = 0;
        options.Environment = builder.Environment.EnvironmentName;
    });
}

// ASP.NET Core
builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddAuthorization();
builder.Services.AddHealthChecks();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    foreach (var proxy in builder.Configuration.GetSection("ReverseProxy:KnownProxies").Get<string[]>() ?? [])
        options.KnownProxies.Add(IPAddress.Parse(proxy));
});

// Real-time communication for multiplayer rooms
builder.Services.AddSingleton<HubTrafficFilter>();
builder.Services.AddSignalR(options => options.AddFilter<HubTrafficFilter>());
builder.Services.AddCors(options =>
{
    options.AddPolicy("ReactClient", policy =>
    {
        var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        if (origins.Length > 0)
            policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
    });
});

// Game engine services
builder.Services.AddSingleton<DealService>();
builder.Services.AddSingleton<BiddingService>();

builder.Services.AddSingleton<AnnouncementService>();
builder.Services.AddSingleton<PlayRules>();
builder.Services.AddSingleton<TrickService>();

// Scoring configuration and rules
builder.Services.AddSingleton<RuseScoringOptions>();
builder.Services.AddSingleton<IScoringRules, RuseScoringRules>();
builder.Services.AddSingleton<ScoringService>();
builder.Services.AddSingleton<DropCardsService>();
builder.Services.AddSingleton<IDropSimulation, DropSimulation>();
builder.Services.AddSingleton<DropProofSolver>();
builder.Services.AddSingleton<DropAnnouncementGuard>();

builder.Services.AddSingleton<BlockList>();
builder.Services.AddSingleton<RoomManager>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(builder.Configuration.GetSection("ActionTiming").Get<ActionTimingOptions>() ?? new ActionTimingOptions());
builder.Services.AddSingleton(builder.Configuration.GetSection("RoomLifecycle").Get<RoomLifecycleOptions>() ?? new RoomLifecycleOptions());
builder.Services.AddSingleton(new BelotRuse.Api.Leagues.LeagueSeasons());
builder.Services.AddSingleton(new CupSchedule(builder.Configuration.GetSection("Cups").Get<CupOptions>() ?? new CupOptions()));
builder.Services.AddHostedService<ActionTimerService>();
builder.Services.AddSingleton<RoomQuota>();
builder.Services.AddSingleton(new ChallengeCalendar());
builder.Services.AddSingleton(new ClientAddress(builder.Configuration["ReverseProxy:ClientIpHeader"]));
builder.Services.AddSingleton<PokerRooms>();
builder.Services.AddSingleton<Presence>();
builder.Services.AddHostedService<PokerTimerService>();
builder.Services.AddSingleton<SantaseRooms>();
builder.Services.AddSingleton<TableChat>();
builder.Services.AddRoomDirectory();
builder.Services.AddHostedService<SantaseTimerService>();

// Optional accounts: Supabase Auth issues the tokens, our Postgres tables hold the data.
var accounts = AccountsOptions.From(builder.Configuration);
accounts.CheckEnvironment(builder.Environment.IsProduction());
builder.Services.AddSingleton(accounts);
// Optional premium through Paddle; prize days from cups count even while selling is off.
var billing = builder.Configuration.GetSection("Billing").Get<BillingOptions>() ?? new BillingOptions();
builder.Services.AddSingleton(billing);
builder.Services.AddHttpClient("paddle", client => client.Timeout = TimeSpan.FromSeconds(10));
// Optional notifications on phones and computers, for signed-in players who turn them on.
var push = builder.Configuration.GetSection("Push").Get<PushOptions>() ?? new PushOptions();
var pushOn = accounts.Enabled && push.Ready;
builder.Services.AddSingleton(push);
if (pushOn) builder.Services.AddPushNotifications();
if (accounts.Enabled) builder.Services.AddPlayerPages();
if (accounts.Supabase)
{
    builder.Services.AddSingleton(NpgsqlDataSource.Create(accounts.ConnectionString!));
    builder.Services.AddSingleton<IProfileStore, PostgresProfileStore>();
    builder.Services.AddHostedService<DatabaseMigrator>();
    // One cache of Supabase's signing keys, shared by HTTP requests and the game hubs.
    var signingKeys = new ConfigurationManager<OpenIdConnectConfiguration>(
        accounts.JwksUrl, new SupabaseKeys(), new HttpDocumentRetriever { RequireHttps = true });
    builder.Services.AddSingleton<IConfigurationManager<OpenIdConnectConfiguration>>(signingKeys);
    builder.Services.AddSingleton<AccountTokens>();
    builder.Services.AddSingleton<IAccountTokens>(services => services.GetRequiredService<AccountTokens>());
    builder.Services.AddSingleton<IPlayerAccounts, SupabasePlayerAccounts>();
    builder.Services.AddSingleton<IMatchStore, PostgresMatchStore>();
    builder.Services.AddSingleton<Leaderboard>();
    builder.Services.AddSingleton<IFriendStore, PostgresFriendStore>();
    builder.Services.AddSingleton<IBlockStore, PostgresBlockStore>();
    builder.Services.AddSingleton<IReportStore, PostgresReportStore>();
    builder.Services.AddSingleton<ICupStore, PostgresCupStore>();
    builder.Services.AddSingleton<IAchievementStore, PostgresAchievementStore>();
    builder.Services.AddSingleton<IChallengeStore, PostgresChallengeStore>();
    builder.Services.AddSingleton<IPremiumStore, PostgresPremiumStore>();
    builder.Services.AddSingleton<BelotRuse.Api.Leagues.ILeagueStore, BelotRuse.Api.Leagues.PostgresLeagueStore>();
    builder.Services.AddSingleton<CupBoard>();
    builder.Services.AddHostedService<CupFinalizer>();
    builder.Services.AddSingleton<SocialNotifier>();
    builder.Services.AddSingleton<IMessageStore, PostgresMessageStore>();
    builder.Services.AddSingleton<IPushStore, PostgresPushStore>();
    builder.Services.AddSingleton<Messenger>();
    builder.Services.AddHostedService<MessageCleanup>();
    builder.Services.AddSingleton<IAchievementNotifier, AchievementNotifier>();
    builder.Services.AddSingleton<QueuedMatchRecorder>();
    builder.Services.AddSingleton<IMatchRecorder>(services => services.GetRequiredService<QueuedMatchRecorder>());
    builder.Services.AddHostedService(services => services.GetRequiredService<QueuedMatchRecorder>());
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.ConfigurationManager = signingKeys;
        options.TokenValidationParameters = AccountTokens.Parameters(accounts);
    });
}
else if (accounts.Dev)
{
    // Test accounts: the same features as Supabase, kept in memory and gone on restart.
    var matches = new InMemoryMatchStore();
    var profiles = new InMemoryProfileStore();
    builder.Services.AddSingleton<IAccountTokens, DevTokens>();
    builder.Services.AddSingleton<IProfileStore>(profiles);
    builder.Services.AddSingleton<IPlayerAccounts, SupabasePlayerAccounts>();
    builder.Services.AddSingleton<IMatchStore>(matches);
    builder.Services.AddSingleton<Leaderboard>();
    builder.Services.AddSingleton<IFriendStore>(new InMemoryFriendStore(matches, profiles.DisplayName));
    builder.Services.AddSingleton<IBlockStore, InMemoryBlockStore>();
    builder.Services.AddSingleton<IReportStore, InMemoryReportStore>();
    builder.Services.AddSingleton<ICupStore, InMemoryCupStore>();
    builder.Services.AddSingleton<IAchievementStore, InMemoryAchievementStore>();
    builder.Services.AddSingleton<IChallengeStore, InMemoryChallengeStore>();
    builder.Services.AddSingleton<IPremiumStore, InMemoryPremiumStore>();
    builder.Services.AddSingleton<BelotRuse.Api.Leagues.ILeagueStore>(services =>
        new BelotRuse.Api.Leagues.InMemoryLeagueStore(services.GetRequiredService<TimeProvider>(), profiles.DisplayName));
    builder.Services.AddSingleton<CupBoard>();
    builder.Services.AddHostedService<CupFinalizer>();
    builder.Services.AddSingleton<SocialNotifier>();
    builder.Services.AddSingleton<IMessageStore, InMemoryMessageStore>();
    builder.Services.AddSingleton<IPushStore, InMemoryPushStore>();
    builder.Services.AddSingleton<Messenger>();
    builder.Services.AddHostedService<MessageCleanup>();
    builder.Services.AddSingleton<IAchievementNotifier, AchievementNotifier>();
    builder.Services.AddSingleton<QueuedMatchRecorder>();
    builder.Services.AddSingleton<IMatchRecorder>(services => services.GetRequiredService<QueuedMatchRecorder>());
    builder.Services.AddHostedService(services => services.GetRequiredService<QueuedMatchRecorder>());
    builder.Services.AddAuthentication(DevAuthenticationHandler.SchemeName)
        .AddScheme<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions, DevAuthenticationHandler>(DevAuthenticationHandler.SchemeName, null);
}
else
{
    builder.Services.AddSingleton<IPlayerAccounts, NoPlayerAccounts>();
    builder.Services.AddSingleton<IBlockStore, InMemoryBlockStore>();
    builder.Services.AddSingleton<IReportStore, InMemoryReportStore>();
    builder.Services.AddSingleton<IMatchRecorder, NoMatchRecorder>();
}

var app = builder.Build();

// Table chat lives in memory beside the rooms and is forgotten with each room; so is the creator's place in the room limit.
{
    var chat = app.Services.GetRequiredService<TableChat>();
    var quota = app.Services.GetRequiredService<RoomQuota>();
    app.Services.GetRequiredService<RoomManager>().RoomRemoved += code => quota.Removed("belote", code);
    app.Services.GetRequiredService<PokerRooms>().RoomRemoved += code => quota.Removed("poker", code);
    app.Services.GetRequiredService<SantaseRooms>().RoomRemoved += code => quota.Removed("santase", code);
    app.Services.GetRequiredService<RoomManager>().RoomRemoved += code => chat.Remove("belote", code);
    app.Services.GetRequiredService<PokerRooms>().RoomRemoved += code => chat.Remove("poker", code);
    app.Services.GetRequiredService<SantaseRooms>().RoomRemoved += code => chat.Remove("santase", code);
}
if (accounts.Dev)
    app.Logger.LogWarning("Test accounts are on (DevAccounts:Enabled): anyone can sign in as anyone and nothing is saved. Never use this in production.");

if (!string.IsNullOrWhiteSpace(push.PrivateKey) && !push.Ready)
    app.Logger.LogError("Push:PrivateKey is not a valid key (32 bytes in base64url), so notifications are off.");

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseForwardedHeaders();
if (app.Configuration.GetValue("Hosting:HttpsRedirect", true))
    app.UseHttpsRedirection();
// With the site on its own domain (its origin is allowed here), search engines shouldn't list this server's copy of it.
var separateSite = app.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() is { Length: > 0 };
if (!app.Environment.IsDevelopment())
{
    app.Use(async (context, next) =>
    {
        var host = context.Request.Host.ToUriComponent();
        context.Response.Headers.XContentTypeOptions = "nosniff";
        context.Response.Headers.ContentSecurityPolicy = SecurityHeaders.ContentSecurityPolicy(host, accounts, monitoring, billing);
        context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        if (separateSite) context.Response.Headers["X-Robots-Tag"] = "noindex";
        await next();
    });
}
// The pre-rendered rules pages live in folders (/pravila/belot/index.html). Without the trailing slash
// the SPA fallback would answer, so send those addresses to the folder.
app.Use(async (context, next) =>
{
    var path = context.Request.Path.Value ?? "";
    if (path.StartsWith("/pravila/", StringComparison.Ordinal) && !path.EndsWith('/') && !Path.HasExtension(path))
    {
        context.Response.Redirect($"{path}/{context.Request.QueryString}", permanent: true);
        return;
    }
    await next();
});
app.UseDefaultFiles();
app.UsePrecompressedFiles(app.Environment);
app.UseStaticFiles(StaticDelivery.Options());

app.UseRouting();
app.UseCors("ReactClient");
app.UseRateLimiter();

if (accounts.Enabled) app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapAccounts(accounts, monitoring, pushOn ? push.PublicKey : null);
if (pushOn) app.MapPush();
app.MapCups();
if (accounts.Enabled) app.MapChallenge();
app.MapRoomDirectory();
app.MapBilling();
if (accounts.Dev) app.MapDevAccounts();
if (app.Services.GetService<BelotRuse.Api.Leagues.ILeagueStore>() is not null) BelotRuse.Api.Leagues.LeagueEndpoints.MapLeagues(app);

app.MapHub<BelotHub>("/hubs/belot");
app.MapHub<PokerHub>("/hubs/poker");
app.MapHub<SantaseHub>(SantaseHub.Path);
app.MapHub<SocialHub>(SocialHub.Path);
app.MapHealthChecks("/health");
app.MapFallbackToFile("index.html", StaticDelivery.Options());

app.Run();

