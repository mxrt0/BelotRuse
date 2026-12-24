using System.Security.Claims;
using BelotRuse.Api.Accounts;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Configuration;

namespace BelotRuse.Tests.Accounts;

public class AccountTests
{
    private static readonly Guid UserId = Guid.Parse("7d1c6a8e-5b0f-4c1e-9a77-0f2f3c4d5e6f");
    private static ClaimsPrincipal SignedIn(string sub) => new(new ClaimsIdentity([new Claim("sub", sub)], "test"));

    private static AccountsOptions Options(string? url, string? key, string? connection) =>
        AccountsOptions.From(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Supabase:Url"] = url, ["Supabase:PublishableKey"] = key, ["ConnectionStrings:Accounts"] = connection
        }).Build());

    [Test]
    public void AccountsAreOffUnlessEverySettingIsPresent()
    {
        Assert.Multiple(() =>
        {
            Assert.That(Options(null, null, null).Enabled, Is.False);
            Assert.That(Options("https://abc.supabase.co", "sb_publishable_x", null).Enabled, Is.False);
            Assert.That(Options("http://abc.supabase.co", "sb_publishable_x", "Host=db").Enabled, Is.False);
            Assert.That(Options("https://abc.supabase.co/", "sb_publishable_x", "Host=db").Enabled, Is.True);
        });
        var on = Options("https://abc.supabase.co/", "sb_publishable_x", "Host=db");
        Assert.That(on.Issuer, Is.EqualTo("https://abc.supabase.co/auth/v1"));
        Assert.That(on.JwksUrl, Is.EqualTo("https://abc.supabase.co/auth/v1/.well-known/jwks.json"));
    }

    [Test]
    public void ClientConfigNeverLeaksSettingsWhenAccountsAreOff()
    {
        Assert.That(AccountEndpoints.Config(Options(null, "key", null)).Value, Is.EqualTo(new ClientConfig(false, null, null)));
        Assert.That(AccountEndpoints.Config(Options("https://abc.supabase.co", "key", "Host=db")).Value,
            Is.EqualTo(new ClientConfig(true, "https://abc.supabase.co", "key")));
    }

    [Test]
    public void ProfilesAcceptKnownSettingsAndTrimTheName()
    {
        var (profile, error) = ProfileRules.Parse("""
            {"displayName":"  Мартин  ","settings":{"sound":false,"vibration":true,"ascending":true,"avatar":"fox","color":"ruby","felt":"blue","cardBack":"red"}}
            """);
        Assert.That(error, Is.Null);
        Assert.That(profile!.DisplayName, Is.EqualTo("Мартин"));
        Assert.That(profile.Settings, Is.EqualTo(new ProfileSettings
        {
            Sound = false, Vibration = true, Ascending = true, Avatar = "fox", Color = "ruby", Felt = "blue", CardBack = "red"
        }));
        Assert.That(ProfileRules.Parse("""{"displayName":"","settings":{}}""").Error, Is.Null);
    }

    [TestCase("""{"displayName":"1234567890123456789012345","settings":{}}""")]
    [TestCase("""{"displayName":"a\u0007b","settings":{}}""")]
    [TestCase("""{"displayName":"a","settings":{"admin":true}}""")]
    [TestCase("""{"displayName":"a","settings":{},"userId":"x"}""")]
    [TestCase("""{"displayName":"a","settings":{"avatar":"dragon"}}""")]
    [TestCase("""{"displayName":"a","settings":{"color":"pink"}}""")]
    [TestCase("""{"displayName":"a","settings":{"felt":"<script>"}}""")]
    [TestCase("""{"displayName":"a","settings":{"sound":"yes"}}""")]
    [TestCase("""{"displayName":"a"}""")]
    [TestCase("not json")]
    public void ProfilesRejectAnythingElse(string body) =>
        Assert.That(ProfileRules.Parse(body).Profile, Is.Null);

    [Test]
    public async Task SignedInPlayersReadAndSaveTheirOwnProfile()
    {
        var store = new InMemoryProfileStore();
        var user = SignedIn(UserId.ToString());

        var first = await AccountEndpoints.Get(user, store, CancellationToken.None);
        var page = (await store.Address(UserId, CancellationToken.None)).PublicId;
        Assert.That(((Ok<ProfileView>)first.Result).Value, Is.EqualTo(new ProfileView("", new ProfileSettings(), null) { PublicId = page }));

        var saved = await AccountEndpoints.Put(user, store, """{"displayName":"Ани","settings":{"avatar":"owl"}}""", CancellationToken.None);
        Assert.That(saved.Result, Is.TypeOf<Ok<ProfileView>>());
        var again = (Ok<ProfileView>)(await AccountEndpoints.Get(user, store, CancellationToken.None)).Result;
        Assert.That(again.Value!.DisplayName, Is.EqualTo("Ани"));
        Assert.That(again.Value.Settings.Avatar, Is.EqualTo("owl"));

        var other = (Ok<ProfileView>)(await AccountEndpoints.Get(SignedIn(Guid.NewGuid().ToString()), store, CancellationToken.None)).Result;
        Assert.That(other.Value!.DisplayName, Is.Empty);
    }

    [Test]
    public async Task BadRequestsAndMissingUsersAreRefused()
    {
        var store = new InMemoryProfileStore();
        var bad = await AccountEndpoints.Put(SignedIn(UserId.ToString()), store, """{"displayName":"a","settings":{"avatar":"x"}}""", CancellationToken.None);
        Assert.That(bad.Result, Is.TypeOf<BadRequest<string>>());
        var anonymous = await AccountEndpoints.Get(new ClaimsPrincipal(new ClaimsIdentity()), store, CancellationToken.None);
        Assert.That(anonymous.Result, Is.TypeOf<UnauthorizedHttpResult>());
        var notAGuid = await AccountEndpoints.Get(SignedIn("service_role"), store, CancellationToken.None);
        Assert.That(notAGuid.Result, Is.TypeOf<UnauthorizedHttpResult>());
    }

    [Test]
    public void MigrationsAreEmbeddedAndRunInNameOrderOnce()
    {
        var embedded = DatabaseMigrator.Embedded();
        Assert.That(embedded.Select(migration => migration.Id), Does.Contain("001_profiles"));
        Assert.That(embedded.Single(migration => migration.Id == "001_profiles").Sql, Does.Contain("enable row level security"));

        var all = new[] { ("010_later", "c"), ("001_first", "a"), ("002_second", "b") };
        Assert.That(DatabaseMigrator.Pending(all, new HashSet<string> { "001_first" }).Select(migration => migration.Item1),
            Is.EqualTo(new[] { "002_second", "010_later" }));
        Assert.That(DatabaseMigrator.Pending(all, new HashSet<string> { "001_first", "002_second", "010_later" }), Is.Empty);
    }

    [Test]
    public void SupabaseUriConnectionStringsBecomeNpgsqlOnes()
    {
        var converted = new Npgsql.NpgsqlConnectionStringBuilder(AccountsOptions.ToNpgsql(
            "postgresql://postgres.abcdef:p%40ss%3Aw0rd@aws-0-eu-central-1.pooler.supabase.com:5432/postgres"));
        Assert.Multiple(() =>
        {
            Assert.That(converted.Host, Is.EqualTo("aws-0-eu-central-1.pooler.supabase.com"));
            Assert.That(converted.Port, Is.EqualTo(5432));
            Assert.That(converted.Database, Is.EqualTo("postgres"));
            Assert.That(converted.Username, Is.EqualTo("postgres.abcdef"));
            Assert.That(converted.Password, Is.EqualTo("p@ss:w0rd"));
            Assert.That(converted.SslMode, Is.EqualTo(Npgsql.SslMode.Require));
        });
        const string dotNet = "User Id=postgres.abcdef;Password=secret;Server=aws-0-eu-central-1.pooler.supabase.com;Port=5432;Database=postgres";
        Assert.That(AccountsOptions.ToNpgsql(dotNet), Is.EqualTo(dotNet));
        Assert.That(new Npgsql.NpgsqlConnectionStringBuilder(AccountsOptions.WithPoolLimit(dotNet)).MaxPoolSize, Is.EqualTo(AccountsOptions.MaxPoolSize));
        Assert.That(new Npgsql.NpgsqlConnectionStringBuilder(AccountsOptions.WithPoolLimit("Host=db;Maximum Pool Size=3")).MaxPoolSize, Is.EqualTo(3));
        Assert.That(Options("https://abc.supabase.co", "key", "postgres://u:p@h/db").ConnectionString, Does.Contain("Host=h"));
    }
}
