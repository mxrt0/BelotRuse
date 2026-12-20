using System.Security.Claims;
using System.Text.Json;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Social;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Tests.Social;

public sealed class MessageTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static readonly Guid Ana = Guid.Parse("00000000-0000-0000-0000-00000000000a");
    private static readonly Guid Boris = Guid.Parse("00000000-0000-0000-0000-00000000000b");
    private static readonly Guid Vera = Guid.Parse("00000000-0000-0000-0000-00000000000c");
    private static ClaimsPrincipal SignedIn(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));

    private Clock _clock = null!;
    private InMemoryFriendStore _friends = null!;
    private InMemoryBlockStore _blockStore = null!;
    private InMemoryMessageStore _store = null!;
    private Messenger _messenger = null!;

    [SetUp]
    public async Task SetUp()
    {
        _clock = new Clock();
        _friends = new InMemoryFriendStore();
        _blockStore = new InMemoryBlockStore();
        _store = new InMemoryMessageStore(_clock);
        _messenger = new Messenger(_store, _friends, new BlockList(_blockStore), _clock);
        await _friends.Request(Ana, Boris, default);
        await _friends.Accept(Boris, Ana, default);
    }

    private void Tick(double seconds = 1.5) => _clock.Now = _clock.Now.AddSeconds(seconds);

    [Test]
    public async Task FriendsCanWriteAndTheTextIsCleaned()
    {
        var sent = await _messenger.Send(Ana, Boris, "  здрасти,\n\nкак си?  ", default);
        Assert.Multiple(() =>
        {
            Assert.That(sent.Text, Is.EqualTo("здрасти, как си?"));
            Assert.That((sent.FromId, sent.ToId, sent.Read), Is.EqualTo((Ana, Boris, false)));
        });
    }

    [TestCase("   ", MessageRules.Empty)]
    [TestCase("pi4ka", MessageRules.Offensive)]
    public void EmptyOrOffensiveMessagesAreRefused(string text, string reason)
    {
        var refused = Assert.ThrowsAsync<InvalidOperationException>(() => _messenger.Send(Ana, Boris, text, default));
        Assert.That(refused!.Message, Is.EqualTo(reason));
    }

    [Test]
    public void LongMessagesAreRefused()
    {
        var refused = Assert.ThrowsAsync<InvalidOperationException>(() => _messenger.Send(Ana, Boris, new string('я', MessageRules.MaxLength + 1), default));
        Assert.That(refused!.Message, Is.EqualTo(MessageRules.TooLong));
        Assert.DoesNotThrowAsync(() => _messenger.Send(Ana, Boris, new string('я', MessageRules.MaxLength), default));
    }

    [Test]
    public async Task OnlyFriendsWithoutABlockCanTalk()
    {
        var stranger = Assert.ThrowsAsync<InvalidOperationException>(() => _messenger.Send(Ana, Vera, "здрасти", default));
        Assert.That(stranger!.Message, Is.EqualTo(MessageRules.NotFriends));
        Assert.That(await _messenger.CanTalk(Ana, Ana, default), Is.False);

        await _blockStore.Block(Boris, Ana, default);
        Assert.That(await _messenger.CanTalk(Ana, Boris, default), Is.False, "a block either way stops messages");
        Assert.ThrowsAsync<InvalidOperationException>(() => _messenger.Send(Ana, Boris, "здрасти", default));
    }

    [Test]
    public async Task ASenderWaitsASecondAndHasADailyLimit()
    {
        await _messenger.Send(Ana, Boris, "едно", default);
        var fast = Assert.ThrowsAsync<InvalidOperationException>(() => _messenger.Send(Ana, Boris, "две", default));
        Assert.That(fast!.Message, Is.EqualTo(MessageRules.TooFast));
        Assert.DoesNotThrowAsync(() => _messenger.Send(Boris, Ana, "отговор", default), "each sender has their own gap");

        for (var i = 1; i < MessageRules.PerDay; i++) { Tick(); await _messenger.Send(Ana, Boris, $"№{i}", default); }
        Tick();
        var daily = Assert.ThrowsAsync<InvalidOperationException>(() => _messenger.Send(Ana, Boris, "още", default));
        Assert.That(daily!.Message, Is.EqualTo(MessageRules.DailyLimit));
        Tick(24 * 60 * 60);
        Assert.DoesNotThrowAsync(() => _messenger.Send(Ana, Boris, "нов ден", default));
    }

    [Test]
    public async Task ConversationsCountUnreadAndPagesGoBackwards()
    {
        for (var i = 1; i <= 60; i++) { Tick(); await _messenger.Send(Boris, Ana, $"№{i}", default); }
        var list = (Ok<IReadOnlyList<Conversation>>)(await MessageEndpoints.Conversations(SignedIn(Ana), _store, _messenger, default)).Result;
        Assert.That(list.Value!.Single(), Has.Property(nameof(Conversation.FriendId)).EqualTo(Boris).And.Property(nameof(Conversation.Unread)).EqualTo(60));

        var newest = (Ok<IReadOnlyList<DirectMessage>>)(await MessageEndpoints.Between(Boris, null, SignedIn(Ana), _store, _messenger, default)).Result;
        Assert.That(newest.Value!.Select(message => message.Text), Is.EqualTo(Enumerable.Range(11, 50).Select(i => $"№{i}")));
        var older = (Ok<IReadOnlyList<DirectMessage>>)(await MessageEndpoints.Between(Boris, newest.Value![0].Id, SignedIn(Ana), _store, _messenger, default)).Result;
        Assert.That(older.Value!.Select(message => message.Text), Is.EqualTo(Enumerable.Range(1, 10).Select(i => $"№{i}")));

        Assert.That((await MessageEndpoints.MarkRead(Boris, SignedIn(Ana), _store, _messenger, default)).Result, Is.TypeOf<NoContent>());
        var after = (Ok<IReadOnlyList<Conversation>>)(await MessageEndpoints.Conversations(SignedIn(Ana), _store, _messenger, default)).Result;
        Assert.That(after.Value!.Single().Unread, Is.Zero);
        var boris = (Ok<IReadOnlyList<Conversation>>)(await MessageEndpoints.Conversations(SignedIn(Boris), _store, _messenger, default)).Result;
        Assert.That(boris.Value!.Single().Unread, Is.Zero, "your own messages are never unread for you");
    }

    [Test]
    public async Task UnfriendingHidesTheHistory()
    {
        await _messenger.Send(Ana, Boris, "здрасти", default);
        await _friends.Remove(Boris, Ana, default);
        var list = (Ok<IReadOnlyList<Conversation>>)(await MessageEndpoints.Conversations(SignedIn(Ana), _store, _messenger, default)).Result;
        Assert.Multiple(async () =>
        {
            Assert.That(list.Value, Is.Empty);
            Assert.That((await MessageEndpoints.Between(Boris, null, SignedIn(Ana), _store, _messenger, default)).Result, Is.TypeOf<NotFound>());
            Assert.That((await MessageEndpoints.MarkRead(Boris, SignedIn(Ana), _store, _messenger, default)).Result, Is.TypeOf<NotFound>());
            Assert.That((await MessageEndpoints.Conversations(new ClaimsPrincipal(new ClaimsIdentity()), _store, _messenger, default)).Result,
                Is.TypeOf<UnauthorizedHttpResult>());
        });
    }

    [Test]
    public async Task MessagesOlderThanThirtyDaysAreDeleted()
    {
        await _messenger.Send(Ana, Boris, "старо", default);
        Tick(29 * 24 * 60 * 60);
        await _messenger.Send(Ana, Boris, "ново", default);
        Tick(2 * 24 * 60 * 60);
        Assert.That(await _store.DeleteBefore(_clock.Now - MessageRules.Retention, default), Is.EqualTo(1));
        Assert.That((await _store.Export(Ana, default)).Select(message => message.Text), Is.EqualTo(new[] { "ново" }));
    }

    [Test]
    public async Task TheExportHoldsThePlayersMessages()
    {
        await _messenger.Send(Ana, Boris, "здрасти", default);
        Tick();
        await _messenger.Send(Boris, Ana, "здравей", default);
        var result = (FileContentHttpResult)(await AccountEndpoints.Export(SignedIn(Ana), new InMemoryProfileStore(), new InMemoryMatchStore(),
            _clock, default, messages: _store)).Result;
        var export = JsonSerializer.Deserialize<AccountExport>(result.FileContents.Span, JsonSerializerOptions.Web)!;
        Assert.That(export.Messages.Select(message => message.Text), Is.EqualTo(new[] { "здрасти", "здравей" }));
    }

    [Test]
    public void TheMigrationCascadesAndLimitsTheText()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "013_messages").Sql;
        Assert.Multiple(() =>
        {
            Assert.That(sql.Split("references auth.users (id) on delete cascade").Length - 1, Is.EqualTo(2));
            Assert.That(sql, Does.Contain($"char_length(body) between 1 and {MessageRules.MaxLength}"));
            Assert.That(sql, Does.Contain("enable row level security"));
        });
    }
}
