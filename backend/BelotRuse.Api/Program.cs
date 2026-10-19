using BelotRoom.Game.Announcements;
using BelotRoom.Game.Scoring;
using BelotRoom.Game.Scoring.Interfaces;
using BelotRoom.Game.Services;

var builder = WebApplication.CreateBuilder(args);

// ASP.NET Core
builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddAuthorization();

// Real-time communication for multiplayer rooms
builder.Services.AddSignalR();

// Game engine services
builder.Services.AddSingleton<DealService>();
builder.Services.AddSingleton<BiddingService>();

builder.Services.AddSingleton<AnnouncementService>();
builder.Services.AddSingleton<TrickService>();

// Scoring configuration and rules
builder.Services.AddSingleton<RuseScoringOptions>();
builder.Services.AddSingleton<IScoringRules, RuseScoringRules>();
builder.Services.AddSingleton<ScoringService>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseAuthorization();

app.MapControllers();

app.Run();

