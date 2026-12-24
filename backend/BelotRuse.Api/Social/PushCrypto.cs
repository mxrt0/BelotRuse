using System.Buffers.Binary;
using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace BelotRuse.Api.Social;

/// <summary>
/// Web push encryption (RFC 8291, aes128gcm) and the server's signature on each request (VAPID, RFC 8292).
/// Only the browser that subscribed can read a notification; the push service in between can't.
/// </summary>
public static class PushCrypto
{
    public const int KeyLength = 65;
    public const int AuthLength = 16;
    private const int RecordSize = 4096;
    /// <summary>The most one record can carry, after the padding mark and the authentication tag.</summary>
    public const int MaxPayload = RecordSize - 17 - KeyLength - 21;

    /// <summary>The key pair for a private key: 32 bytes. The public half is worked out from it.</summary>
    public static ECParameters KeyPair(byte[] privateKey)
    {
        if (privateKey.Length != 32) throw new CryptographicException("A push key is 32 bytes.");
        using var key = ECDiffieHellman.Create(new ECParameters { Curve = ECCurve.NamedCurves.nistP256, D = privateKey });
        return key.ExportParameters(true);
    }

    /// <summary>An uncompressed P-256 point: 0x04, X, Y.</summary>
    public static byte[] PublicKey(ECParameters key) => [4, .. key.Q.X!, .. key.Q.Y!];

    /// <summary>Whether a browser's key is a real point on the curve, checked before it is stored.</summary>
    public static bool IsPublicKey(byte[] point)
    {
        try { using var key = Import(point); return true; }
        // Windows reports a point off the curve as an unsupported one.
        catch (Exception error) when (error is CryptographicException or PlatformNotSupportedException) { return false; }
    }

    private static ECDiffieHellman Import(byte[] point)
    {
        if (point.Length != KeyLength || point[0] != 4) throw new CryptographicException("Not an uncompressed P-256 point.");
        return ECDiffieHellman.Create(new ECParameters
        {
            Curve = ECCurve.NamedCurves.nistP256,
            Q = new ECPoint { X = point[1..33], Y = point[33..] }
        });
    }

    /// <summary>The encrypted request body, with a fresh key and salt for every message.</summary>
    public static byte[] Encrypt(byte[] payload, byte[] browserKey, byte[] auth)
    {
        using var sender = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
        return Encrypt(payload, browserKey, auth, sender, RandomNumberGenerator.GetBytes(16));
    }

    /// <summary>With the sender's key and salt given, so a test can compare with the values published in RFC 8291.</summary>
    public static byte[] Encrypt(byte[] payload, byte[] browserKey, byte[] auth, ECDiffieHellman sender, byte[] salt)
    {
        if (payload.Length > MaxPayload) throw new ArgumentException("The notification is too long.", nameof(payload));
        using var receiver = Import(browserKey);
        var senderKey = PublicKey(sender.ExportParameters(false));
        var secret = sender.DeriveRawSecretAgreement(receiver.PublicKey);
        var material = HKDF.DeriveKey(HashAlgorithmName.SHA256, secret, 32, auth, [.. "WebPush: info\0"u8, .. browserKey, .. senderKey]);
        var key = HKDF.DeriveKey(HashAlgorithmName.SHA256, material, 16, salt, "Content-Encoding: aes128gcm\0"u8.ToArray());
        var nonce = HKDF.DeriveKey(HashAlgorithmName.SHA256, material, 12, salt, "Content-Encoding: nonce\0"u8.ToArray());

        // One record; 2 marks the last one.
        byte[] plain = [.. payload, 2];
        var cipher = new byte[plain.Length];
        var tag = new byte[16];
        using (var aes = new AesGcm(key, tag.Length)) aes.Encrypt(nonce, plain, cipher, tag);

        var size = new byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(size, RecordSize);
        return [.. salt, .. size, KeyLength, .. senderKey, .. cipher, .. tag];
    }

    /// <summary>The Authorization header: a short-lived token for this push service, signed with the site's key.</summary>
    public static string Authorization(ECParameters key, string audience, string subject, DateTimeOffset expires)
    {
        var claims = JsonSerializer.SerializeToUtf8Bytes(new { aud = audience, exp = expires.ToUnixTimeSeconds(), sub = subject });
        var token = $"{Base64Url.EncodeToString("""{"typ":"JWT","alg":"ES256"}"""u8)}.{Base64Url.EncodeToString(claims)}";
        using var signer = ECDsa.Create(key);
        var signature = signer.SignData(Encoding.ASCII.GetBytes(token), HashAlgorithmName.SHA256);
        return $"vapid t={token}.{Base64Url.EncodeToString(signature)}, k={Base64Url.EncodeToString(PublicKey(key))}";
    }
}
