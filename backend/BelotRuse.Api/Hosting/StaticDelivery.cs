using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Net.Http.Headers;

namespace BelotRuse.Api.Hosting;

/// <summary>
/// How the built frontend is sent. The build writes .br and .gz copies of text files (scripts/compress.ts);
/// a browser that accepts one gets it as it is, so nothing is compressed per request. Files under /assets/
/// have a content hash in their name and never change, so browsers keep them a year; everything else
/// (pages, icons, sounds) is checked again each time and comes back as a cheap 304 when unchanged.
/// </summary>
public static class StaticDelivery
{
    public const string AssetCache = "public, max-age=31536000, immutable";
    public const string PageCache = "no-cache";

    private static readonly HashSet<string> Compressible = new(StringComparer.OrdinalIgnoreCase)
        { ".js", ".css", ".html", ".svg", ".json", ".webmanifest", ".xml", ".txt" };

    private static readonly (string Encoding, string Extension)[] Copies = [("br", ".br"), ("gzip", ".gz")];

    /// <summary>The encodings to try, best first, that the browser accepts (q=0 means "not this one").</summary>
    public static IEnumerable<(string Encoding, string Extension)> Accepted(IList<StringWithQualityHeaderValue> acceptEncoding)
    {
        bool Accepts(string encoding) => acceptEncoding.Any(value =>
            (value.Value.Equals(encoding, StringComparison.OrdinalIgnoreCase) || value.Value == "*") && (value.Quality ?? 1) > 0) &&
            !acceptEncoding.Any(value => value.Value.Equals(encoding, StringComparison.OrdinalIgnoreCase) && value.Quality == 0);
        return Copies.Where(copy => Accepts(copy.Encoding));
    }

    public static bool IsCompressible(string path) => Compressible.Contains(Path.GetExtension(path));

    /// <summary>Cache-Control for a served path (the original path, before any .br/.gz rewrite).</summary>
    public static string CacheControl(string path) => path.StartsWith("/assets/", StringComparison.Ordinal) ? AssetCache : PageCache;

    /// <summary>Points requests for built text files at their compressed copy when the browser takes it. Runs before UseStaticFiles.</summary>
    public static IApplicationBuilder UsePrecompressedFiles(this IApplicationBuilder app, IWebHostEnvironment environment) => app.Use(async (context, next) =>
    {
        var request = context.Request;
        var path = request.Path.Value;
        if ((HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method)) && path is not null && IsCompressible(path))
        {
            context.Response.Headers.Append(HeaderNames.Vary, HeaderNames.AcceptEncoding);
            foreach (var (encoding, extension) in Accepted(request.GetTypedHeaders().AcceptEncoding))
            {
                if (!environment.WebRootFileProvider.GetFileInfo(path + extension).Exists) continue;
                request.Path = path + extension;
                context.Response.Headers.ContentEncoding = encoding;
                break;
            }
        }
        await next();
    });

    /// <summary>Static file options: the original file's type for a .br/.gz copy, and the cache rules above.</summary>
    public static StaticFileOptions Options() => new()
    {
        ContentTypeProvider = new CompressedCopyTypes(),
        OnPrepareResponse = context =>
        {
            var path = context.Context.Request.Path.Value ?? "";
            if (path.EndsWith(".br", StringComparison.Ordinal) || path.EndsWith(".gz", StringComparison.Ordinal)) path = path[..^3];
            context.Context.Response.Headers.CacheControl = CacheControl(path);
        }
    };

    public sealed class CompressedCopyTypes : IContentTypeProvider
    {
        private readonly FileExtensionContentTypeProvider _types = new();

        public bool TryGetContentType(string subpath, out string contentType)
        {
            if (subpath.EndsWith(".br", StringComparison.OrdinalIgnoreCase) || subpath.EndsWith(".gz", StringComparison.OrdinalIgnoreCase))
                subpath = subpath[..^3];
            return _types.TryGetContentType(subpath, out contentType!);
        }
    }
}
