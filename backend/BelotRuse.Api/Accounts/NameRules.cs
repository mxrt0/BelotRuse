using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using BelotRuse.Api.Rooms;

namespace BelotRuse.Api.Accounts;

public enum NameProblem { None, Length, NotAllowed }

/// <summary>
/// The rules for the name a player sits down with: accounts and guests alike. Accounts' names are also unique
/// (without regard to case) and change once in <see cref="ChangeDays"/> days, which the profile store enforces.
/// </summary>
public static partial class NameRules
{
    public const int Min = 3;
    public const int Max = 16;
    public const int ChangeDays = 30;
    public const string WrongLength = "Името трябва да е от 3 до 16 знака.";

    // Names that would pass for the site or its staff. Checked against whole words, so "Ботев" is fine.
    private static readonly HashSet<string> Reserved = new[]
    {
        "admin", "administrator", "moderator", "support", "system", "staff", "official", "bot",
        "админ", "администратор", "модератор", "поддръжка", "съпорт", "система", "екип", "бот"
    }.Select(LookAlike).ToHashSet(StringComparer.Ordinal);

    // The site's own names, refused anywhere in a name.
    private static readonly string[] Site = [LookAlike("kartarena"), LookAlike("картарена"), LookAlike("belotruse")];

    /// <summary>The name as it is saved and shown: no spaces around it and single ones inside.</summary>
    public static string Clean(string? name) => Spaces().Replace((name ?? "").Trim().Normalize(NormalizationForm.FormC), " ");

    /// <summary>What is wrong with a cleaned name.</summary>
    public static NameProblem Problem(string name)
    {
        if (name.Length is < Min or > Max) return NameProblem.Length;
        return name.EnumerateRunes().Any(IsHidden) || IsReserved(name) || NameFilter.IsOffensive(name) ? NameProblem.NotAllowed : NameProblem.None;
    }

    /// <summary>The cleaned name for a seat, or <see cref="ArgumentException"/> with what is wrong.</summary>
    public static string Check(string? name)
    {
        var clean = Clean(name);
        return Problem(clean) switch
        {
            NameProblem.Length => throw new ArgumentException(WrongLength),
            NameProblem.NotAllowed => throw new ArgumentException(NameFilter.Rejected),
            _ => clean
        };
    }

    public static bool IsReserved(string name)
    {
        var words = Words().Matches(name).Select(match => match.Value).ToArray();
        // "Admin", "Adm1n", "admin7" and "A d m i n".
        if (words.Append(string.Concat(words)).Any(word => Reserved.Contains(LookAlike(word)) || Reserved.Contains(LookAlike(word.TrimEnd(Digits))))) return true;
        var joined = LookAlike(string.Concat(words));
        return Site.Any(joined.Contains);
    }

    /// <summary>
    /// A name for a new account from the one it came with (a Google profile or the sign-up form). Attempt 0 keeps it when it fits;
    /// later ones, for a name that is taken, add a number.
    /// </summary>
    public static string Automatic(string? wanted, int attempt)
    {
        var name = Clean(string.Concat((wanted ?? "").EnumerateRunes().Where(rune => !IsHidden(rune) || Rune.IsWhiteSpace(rune))));
        if (name.Length > Max) name = Shorten(name, Max);
        if (Problem(name) != NameProblem.None) return $"{ProfileRules.Unnamed} {RandomNumberGenerator.GetInt32(1000, 100_000)}";
        if (attempt == 0) return name;
        // Two digits read best; more only when those keep being taken.
        var number = attempt < 6 ? RandomNumberGenerator.GetInt32(2, 100) : RandomNumberGenerator.GetInt32(1000, 100_000);
        return $"{Shorten(name, Max - 1 - number.ToString(CultureInfo.InvariantCulture).Length)} {number}";
    }

    // Cuts at a space when enough is left, so a long full name becomes a first name rather than half a surname.
    private static string Shorten(string name, int length)
    {
        if (name.Length <= length) return name;
        var space = name.LastIndexOf(' ', length);
        if (space >= Min) return name[..space];
        return (char.IsHighSurrogate(name[length - 1]) ? name[..(length - 1)] : name[..length]).TrimEnd();
    }

    // Invisible characters would let two names look the same.
    private static bool IsHidden(Rune rune) => Rune.GetUnicodeCategory(rune) is UnicodeCategory.Control or UnicodeCategory.Format
        or UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator or UnicodeCategory.PrivateUse
        or UnicodeCategory.OtherNotAssigned or UnicodeCategory.Surrogate;

    private static readonly char[] Digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

    // Lower case, with Cyrillic letters and digits that look like Latin letters replaced by those.
    private static string LookAlike(string word) => string.Concat(word.ToLowerInvariant().Select(letter => letter switch
    {
        'а' => 'a', 'е' => 'e', 'о' or '0' => 'o', 'р' => 'p', 'с' => 'c', '$' => 's', 'у' => 'y', 'х' => 'x', 'к' => 'k', 'м' => 'm', 'т' or '7' => 't',
        'і' or '1' or '!' or '|' => 'i', 'ѕ' or '5' => 's', '3' => 'e', '4' or '@' => 'a',
        _ => letter
    }));

    [GeneratedRegex(@"\s+")] private static partial Regex Spaces();
    [GeneratedRegex(@"[\p{L}\p{N}@$!|]+")] private static partial Regex Words();
}

public enum NameResult { Changed, Taken, TooSoon }

/// <summary>What came of a rename, and when the next one is allowed (null: at any time).</summary>
public sealed record NameChange(NameResult Result, DateTimeOffset? NextChange);
