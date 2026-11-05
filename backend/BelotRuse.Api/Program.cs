using BelotRuse.Api.Hubs;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Scoring.Interfaces;
using BelotRuse.Game.Services;

var builder = WebApplication.CreateBuilder(args);

// ASP.NET Core
builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddAuthorization();

// Real-time communication for multiplayer rooms
builder.Services.AddSignalR();
builder.Services.AddCors(options =>
{
    options.AddPolicy("ReactClient", policy =>
    {
        policy.WithOrigins("http://localhost:5173")
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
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

builder.Services.AddSingleton<RoomManager>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(builder.Configuration.GetSection("ActionTiming").Get<ActionTimingOptions>() ?? new ActionTimingOptions());
builder.Services.AddHostedService<ActionTimerService>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

app.UseRouting();
app.UseCors("ReactClient");

app.UseAuthorization();

app.MapControllers();

app.MapHub<BelotHub>("/hubs/belot");

app.Run();

