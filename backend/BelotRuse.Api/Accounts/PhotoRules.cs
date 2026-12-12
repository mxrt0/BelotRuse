namespace BelotRuse.Api.Accounts;

/// <summary>Profile photos: the browser crops and shrinks them; the server only accepts small known image types.</summary>
public static class PhotoRules
{
    public const int MaxBytes = 256 * 1024;

    /// <summary>The image type from the file's first bytes, or null when it is not a WebP, JPEG or PNG.</summary>
    public static string? Detect(ReadOnlySpan<byte> data)
    {
        if (data.Length < 12) return null;
        if (data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF) return "image/jpeg";
        if (data[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "image/png";
        if (data[..4].SequenceEqual("RIFF"u8) && data[8..12].SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }

    /// <summary>The address players' browsers load the photo from. The version changes with every upload, so it can be cached forever.</summary>
    public static string Url(Guid userId, long version) => $"/api/avatars/{userId}?v={version}";
}

public sealed record StoredPhoto(byte[] Data, string ContentType, long Version);
