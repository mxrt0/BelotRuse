using System.Globalization;
using System.Text;

namespace BelotRuse.Api.Rooms;

/// <summary>
/// Keeps obviously offensive words out of names strangers see: seat names in every game,
/// public room names and profile names. It is deliberately small. It catches the common
/// Bulgarian and English swear words, including Latin spellings of Bulgarian ones ("putka",
/// "pi4ka") and simple disguises ("f.u.c.k", "sh1t"), without flagging ordinary words that
/// merely contain a few of the same letters. Blocking and reporting cover the rest.
/// </summary>
public static class NameFilter
{
    public const string Rejected = "Please choose a different name.";

    private static readonly System.Text.RegularExpressions.Regex Repeats = new(@"(.)\1{2,}", System.Text.RegularExpressions.RegexOptions.Compiled);

    // Roots that make any word starting with them offensive. Checked against each word, so
    // "небе" or "cocktail" are fine.
    private static readonly string[] CyrillicRoots =
    [
        "путк", "пичк", "курв", "ебан", "ебат", "ебал", "ебеш", "шибан", "шибн", "хуй", "хуя",
        "мамкати", "мамицати", "педерас", "мръсниц", "гъзолиз", "лайнар"
    ];

    private static readonly string[] LatinRoots =
    [
        "fuck", "fuk", "shit", "cunt", "bitch", "nigg", "nigga", "fag", "whore", "slut", "asshole",
        "dickhead", "motherf", "retard", "hitler", "rape", "porn", "pussy", "wank"
    ];

    // Roots distinctive enough to catch anywhere inside a word ("xXfuckXx", "ebaTiMamata"),
    // because no ordinary word or name contains them.
    private static readonly string[] Embedded =
    [
        "путк", "пичк", "курв", "шибан", "ебат", "мамкати",
        "fuck", "nigg", "whore", "asshole", "motherf", "hitler"
    ];

    // Insults spread over two words; checked with the spaces taken out.
    private static readonly string[] Phrases = ["мамкати", "мамицати", "майкати", "ебатимамата"];

    // Words that start with a root above but are fine.
    private static readonly HashSet<string> Allowed = new(StringComparer.Ordinal)
    {
        "fagot", "rapeseed", "shiitake", "shitake"
    };

    /// <summary>True when the name contains an offensive word.</summary>
    public static bool IsOffensive(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return false;
        var latin = Words(Fold(name, latinDigits: true));
        var cyrillic = Words(Transliterate(Fold(name, latinDigits: false)));

        if (latin.Any(word => !Allowed.Contains(word) && LatinRoots.Any(word.StartsWith))) return true;
        if (cyrillic.Any(word => CyrillicRoots.Any(word.StartsWith))) return true;

        var joined = string.Concat(cyrillic);
        if (Phrases.Any(phrase => joined.Contains(phrase, StringComparison.Ordinal))) return true;
        return Embedded.Any(root => latin.Any(word => word.Contains(root, StringComparison.Ordinal)) ||
                                    cyrillic.Any(word => word.Contains(root, StringComparison.Ordinal)));
    }

    /// <summary>Throws <see cref="ArgumentException"/> with <see cref="Rejected"/> for an offensive name.</summary>
    public static string Check(string name) =>
        IsOffensive(name) ? throw new ArgumentException(Rejected) : name;

    // Lower case, accents removed, look-alike digits and symbols turned into letters, and a letter
    // repeated three or more times cut to one ("fuuuuck" -> "fuck"; "asshole" keeps its pair).
    // Digits mean different letters in Bulgarian chat ("4" is "ч", "6" is "ш"), so the caller picks.
    private static string Fold(string text, bool latinDigits)
    {
        var decomposed = text.ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var result = new StringBuilder(decomposed.Length);
        foreach (var character in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark &&
                character != '̆') continue; // keep the breve of "й"
            var mapped = character switch
            {
                '0' => 'o',
                '1' or '!' or '|' => 'i',
                '3' => 'e',
                '4' => latinDigits ? 'a' : '4',
                '5' or '$' => 's',
                '6' => latinDigits ? 'b' : '6',
                '7' => 't',
                '@' => 'a',
                _ => character
            };
            result.Append(mapped);
        }
        return Repeats.Replace(result.ToString().Normalize(NormalizationForm.FormC), "$1");
    }

    // Splits on anything that isn't a letter or a kept digit; single letters separated by dots or
    // spaces ("f.u.c.k") are joined back into one word.
    private static List<string> Words(string text)
    {
        var words = new List<string>();
        var current = new StringBuilder();
        foreach (var character in text)
        {
            if (char.IsLetter(character) || character is '4' or '6') current.Append(character);
            else if (current.Length > 0) { words.Add(current.ToString()); current.Clear(); }
        }
        if (current.Length > 0) words.Add(current.ToString());

        var merged = new List<string>();
        var letters = new StringBuilder();
        foreach (var word in words)
        {
            if (word.Length == 1) { letters.Append(word); continue; }
            if (letters.Length > 0) { merged.Add(letters.ToString()); letters.Clear(); }
            merged.Add(word);
        }
        if (letters.Length > 0) merged.Add(letters.ToString());
        return merged;
    }

    // Bulgarian written in Latin letters ("pi4ka", "putka", "eba") back into Cyrillic.
    private static readonly (string Latin, string Cyrillic)[] Digraphs =
    [
        ("sht", "щ"), ("sh", "ш"), ("ch", "ч"), ("zh", "ж"), ("ts", "ц"), ("yu", "ю"), ("ya", "я"), ("ja", "я"), ("ju", "ю")
    ];

    private static readonly Dictionary<char, string> Letters = new()
    {
        ['a'] = "а", ['b'] = "б", ['v'] = "в", ['w'] = "в", ['g'] = "г", ['d'] = "д", ['e'] = "е", ['z'] = "з",
        ['i'] = "и", ['j'] = "й", ['k'] = "к", ['l'] = "л", ['m'] = "м", ['n'] = "н", ['o'] = "о", ['p'] = "п",
        ['r'] = "р", ['s'] = "с", ['t'] = "т", ['u'] = "у", ['f'] = "ф", ['h'] = "х", ['c'] = "ц", ['y'] = "ъ",
        ['x'] = "кс", ['q'] = "я", ['4'] = "ч", ['6'] = "ш"
    };

    private static string Transliterate(string text)
    {
        var result = new StringBuilder(text.Length);
        for (var index = 0; index < text.Length;)
        {
            var digraph = Digraphs.FirstOrDefault(pair => string.CompareOrdinal(text, index, pair.Latin, 0, pair.Latin.Length) == 0);
            if (digraph.Latin is not null) { result.Append(digraph.Cyrillic); index += digraph.Latin.Length; continue; }
            result.Append(Letters.TryGetValue(text[index], out var cyrillic) ? cyrillic : text[index].ToString());
            index++;
        }
        return result.ToString();
    }
}
