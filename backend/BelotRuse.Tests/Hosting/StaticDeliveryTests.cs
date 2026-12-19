using BelotRuse.Api.Hosting;
using Microsoft.Net.Http.Headers;
using NUnit.Framework;

namespace BelotRuse.Tests.Hosting;

public sealed class StaticDeliveryTests
{
    private static string[] Accepted(string header) =>
        StaticDelivery.Accepted(StringWithQualityHeaderValue.ParseList([header])).Select(copy => copy.Encoding).ToArray();

    [Test]
    public void BrotliComesFirstAndRefusedEncodingsAreSkipped()
    {
        Assert.Multiple(() =>
        {
            Assert.That(Accepted("gzip, deflate, br, zstd"), Is.EqualTo(new[] { "br", "gzip" }));
            Assert.That(Accepted("gzip"), Is.EqualTo(new[] { "gzip" }));
            Assert.That(Accepted("br;q=0, gzip;q=0.5"), Is.EqualTo(new[] { "gzip" }));
            Assert.That(Accepted("*"), Is.EqualTo(new[] { "br", "gzip" }));
            Assert.That(Accepted("*, br;q=0"), Is.EqualTo(new[] { "gzip" }));
            Assert.That(Accepted("identity"), Is.Empty);
        });
    }

    [Test]
    public void HashedAssetsAreKeptAYearAndEverythingElseIsCheckedAgain()
    {
        Assert.Multiple(() =>
        {
            Assert.That(StaticDelivery.CacheControl("/assets/index-abc.js"), Is.EqualTo(StaticDelivery.AssetCache));
            Assert.That(StaticDelivery.CacheControl("/index.html"), Is.EqualTo("no-cache"));
            Assert.That(StaticDelivery.CacheControl("/sounds/pass.mp3"), Is.EqualTo("no-cache"));
            Assert.That(StaticDelivery.CacheControl("/pravila/belot/index.html"), Is.EqualTo("no-cache"));
        });
    }

    [Test]
    public void ACompressedCopyHasItsOriginalsType()
    {
        var types = new StaticDelivery.CompressedCopyTypes();
        Assert.Multiple(() =>
        {
            Assert.That(types.TryGetContentType("/assets/a.js.br", out var js) ? js : null, Is.EqualTo("text/javascript"));
            Assert.That(types.TryGetContentType("/index.html.gz", out var html) ? html : null, Is.EqualTo("text/html"));
            Assert.That(types.TryGetContentType("/assets/a.css", out var css) ? css : null, Is.EqualTo("text/css"));
            Assert.That(StaticDelivery.IsCompressible("/assets/a.js"), Is.True);
            Assert.That(StaticDelivery.IsCompressible("/og-image.png"), Is.False);
        });
    }
}
