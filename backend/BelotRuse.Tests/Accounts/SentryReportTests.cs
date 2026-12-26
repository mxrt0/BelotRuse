using System.Net.WebSockets;
using System.Text;
using BelotRuse.Api.Monitoring;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Sentry.Extensibility;
using Sentry.Protocol.Envelopes;

namespace BelotRuse.Tests.Accounts;

/// <summary>Runs a real hub with the site's Sentry settings, and keeps the reports instead of sending them.</summary>
[NonParallelizable]
public sealed class SentryReportTests
{
    public sealed class FailingHub : Hub
    {
        public void Refuse() => throw new HubException("Please choose a different name.");
        public void Break() => throw new InvalidOperationException("A real bug.");
    }

    private sealed class KeptReports : ITransport
    {
        private readonly StringBuilder _text = new();
        public string Text { get { lock (_text) return _text.ToString(); } }

        public async Task SendEnvelopeAsync(Envelope envelope, CancellationToken cancellationToken = default)
        {
            using var stream = new MemoryStream();
            await envelope.SerializeAsync(stream, null, cancellationToken);
            lock (_text) _text.AppendLine(Encoding.UTF8.GetString(stream.ToArray()));
        }
    }

    [Test]
    public async Task ARefusedPlayerIsNotReportedButACrashIs()
    {
        var refusals = await ReportsAfter("Refuse");
        var crashes = await ReportsAfter("Break");
        Assert.Multiple(() =>
        {
            Assert.That(refusals, Does.Not.Contain("\"type\":\"event\""));
            Assert.That(crashes, Does.Contain("\"type\":\"event\"").And.Contain("A real bug."));
        });
    }

    private static async Task<string> ReportsAfter(string method)
    {
        var reports = new KeptReports();
        var monitoring = MonitoringOptions.From(new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["Sentry:Dsn"] = "https://abc123@o456.ingest.de.sentry.io/789" }).Build());
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.WebHost.UseSentry(options =>
        {
            monitoring.ConfigureSentry(options, "Testing");
            options.Transport = reports;
        });
        builder.Services.AddSignalR();
        await using var app = builder.Build();
        app.MapHub<FailingHub>("/hub");
        await app.StartAsync();

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        using var socket = new ClientWebSocket();
        await socket.ConnectAsync(new Uri(app.Urls.Single().Replace("http://", "ws://") + "/hub"), timeout.Token);
        await Send(socket, "{\"protocol\":\"json\",\"version\":1}", timeout.Token);
        await Send(socket, $"{{\"type\":1,\"invocationId\":\"1\",\"target\":\"{method}\",\"arguments\":[]}}", timeout.Token);
        var received = "";
        var buffer = new byte[4096];
        while (!received.Contains("\"error\""))
        {
            var part = await socket.ReceiveAsync(buffer, timeout.Token);
            received += Encoding.UTF8.GetString(buffer, 0, part.Count);
        }
        await SentrySdk.FlushAsync(TimeSpan.FromSeconds(5));
        await app.StopAsync(timeout.Token);
        return reports.Text;
    }

    private static Task Send(ClientWebSocket socket, string message, CancellationToken cancellation) =>
        socket.SendAsync(Encoding.UTF8.GetBytes(message + '\u001e'), WebSocketMessageType.Text, true, cancellation);
}
