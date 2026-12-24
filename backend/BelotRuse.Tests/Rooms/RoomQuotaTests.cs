using BelotRuse.Api.Rooms;
using Microsoft.AspNetCore.Http;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

public sealed class RoomQuotaTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private Clock _clock = new();
    private RoomQuota _quota = null!;
    private int _codes;

    [SetUp]
    public void SetUp()
    {
        _clock = new Clock();
        _quota = new RoomQuota(_clock);
        _codes = 0;
    }

    private string Create(string? address, string game = "belote") => _quota.Create(address, game, () => $"R{++_codes}", code => code);

    [Test]
    public void AnAddressHoldsALimitedNumberOfRoomsAcrossTheGames()
    {
        var first = Create("a", "poker");
        for (var room = 1; room < RoomQuota.MaxOpen; room++) Create("a", room % 2 == 0 ? "belote" : "santase");
        _clock.Now += RoomQuota.CreatedWindow;
        Assert.That(() => Create("a"), Throws.InvalidOperationException.With.Message.EqualTo(RoomQuota.TooManyOpen));
        Assert.That(() => Create("b"), Throws.Nothing, "someone else is not affected");

        _quota.Removed("belote", first);
        Assert.That(() => Create("a"), Throws.InvalidOperationException, "that code belongs to another game");
        _quota.Removed("poker", first);
        _quota.Removed("poker", first);
        Assert.That(() => Create("a"), Throws.Nothing);
        Assert.That(() => Create("a"), Throws.InvalidOperationException, "closing one frees one place");
    }

    [Test]
    public void OpeningAndClosingRoomsQuicklyIsLimitedToo()
    {
        for (var room = 0; room < RoomQuota.MaxCreated; room++) _quota.Removed("belote", Create("a"));
        Assert.That(() => Create("a"), Throws.InvalidOperationException.With.Message.EqualTo(RoomQuota.TooManyCreated));
        _clock.Now += RoomQuota.CreatedWindow;
        Assert.That(() => Create("a"), Throws.Nothing);
    }

    [Test]
    public void ARefusedRoomTakesNoPlace()
    {
        for (var attempt = 0; attempt < 50; attempt++)
            Assert.Throws<ArgumentException>(() => _quota.Create<string>("a", "belote", () => throw new ArgumentException("name"), code => code));
        for (var room = 0; room < RoomQuota.MaxOpen; room++) Create("a");
    }

    [Test]
    public void WithoutAKnownAddressNothingIsLimited()
    {
        for (var room = 0; room < 50; room++) Create(null);
    }

    [TestCase("203.0.113.7", "203.0.113.7")]
    [TestCase("::ffff:203.0.113.7", "203.0.113.7")]
    [TestCase("2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64")]
    [TestCase("2001:db8:1:2:ffff::1", "2001:db8:1:2::/64")]
    [TestCase("not an address", null)]
    public void AddressesBecomeOneKeyPerHome(string value, string? key) => Assert.That(ClientAddress.Key(value), Is.EqualTo(key));

    [Test]
    public void OnlyTheConfiguredHeaderIsRead()
    {
        var context = new DefaultHttpContext();
        context.Request.Headers["X-Forwarded-For"] = "203.0.113.7";
        Assert.That(new ClientAddress("CF-Connecting-IP").Of(context), Is.Null);
        context.Request.Headers["CF-Connecting-IP"] = "203.0.113.8";
        Assert.That(new ClientAddress("CF-Connecting-IP").Of(context), Is.EqualTo("203.0.113.8"));
        Assert.That(new ClientAddress(null).Of(context), Is.Null);
        Assert.That(new ClientAddress("CF-Connecting-IP").Of(null), Is.Null);
    }
}
