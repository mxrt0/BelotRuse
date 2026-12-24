using System.Runtime.CompilerServices;
using System.Text.Json;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rules;

/// <summary>
/// Plays the beginners' lesson (frontend/src/data/beloteLesson.json) through the real engine, so it can't teach an
/// illegal card, a wrong winner or a wrong score. Where the lesson takes either of two cards, both ways are played.
/// </summary>
[TestFixture]
public sealed class BeloteLessonTests
{
    private readonly JsonElement _lesson = JsonDocument.Parse(File.ReadAllText(LessonPath())).RootElement;

    private static string LessonPath([CallerFilePath] string here = "") =>
        Path.Combine(Path.GetDirectoryName(here)!, "..", "..", "..", "frontend", "src", "data", "beloteLesson.json");

    private static Rank ParseRank(string text) => text switch
    {
        "7" => Rank.Seven, "8" => Rank.Eight, "9" => Rank.Nine, "10" => Rank.Ten,
        "J" => Rank.Jack, "Q" => Rank.Queen, "K" => Rank.King, "A" => Rank.Ace,
        _ => throw new FormatException(text)
    };

    private static Card Parse(string code) => new(code[0] switch
    {
        'C' => Suit.Clubs, 'D' => Suit.Diamonds, 'H' => Suit.Hearts, 'S' => Suit.Spades, _ => throw new FormatException(code)
    }, ParseRank(code[1..]));

    private static Card[] Cards(JsonElement list) => [.. list.EnumerateArray().Select(item => Parse(item.GetString()!))];
    private ContractType Contract => Enum.Parse<ContractType>(_lesson.GetProperty("contract").GetString()!);
    private IEnumerable<JsonElement> Steps(string type) => _lesson.GetProperty("steps").EnumerateArray().Where(step => step.GetProperty("type").GetString() == type);
    private static string Title(JsonElement step) => step.GetProperty("title").GetString()!;

    /// <summary>The lesson's cards, dealt by the engine (3, 2 and 3 from the player after the dealer) and bid as in the lesson.</summary>
    private GameState Deal()
    {
        PlayerSeat[] order = [PlayerSeat.South, PlayerSeat.East, PlayerSeat.North, PlayerSeat.West];
        var hands = order.ToDictionary(seat => seat, seat => Cards(_lesson.GetProperty("hands").GetProperty(seat.ToString())));
        Assert.That(hands.Values.SelectMany(hand => hand).Distinct().Count(), Is.EqualTo(32));
        var deck = new[] { ..3, 3..5, 5..8 }.SelectMany(range => order.SelectMany(seat => hands[seat][range]));
        var dealing = new DealService();
        var state = dealing.CreateInitialDeal(order.Select(seat => new GamePlayer(Guid.NewGuid(), seat.ToString(), seat)), PlayerSeat.West, deck);
        var bidding = new BiddingService(dealing);
        bidding.SubmitAction(state, PlayerSeat.South, BidAction.Bid(Contract));
        foreach (var seat in order.Skip(1)) bidding.SubmitAction(state, seat, BidAction.Pass());
        foreach (var seat in order) Assert.That(state.GetPlayer(seat).Hand, Is.EquivalentTo(hands[seat]));
        return state;
    }

    // Each bit takes the other of two accepted cards, so every way through the lesson is played.
    [Test]
    public void EveryWayThroughTheLessonFollowsTheRules([Range(0, 7)] int choices)
    {
        var state = Deal();
        var announcements = new AnnouncementService();
        var tricks = new TrickService(new PlayRules(), announcements);
        var next = 0;

        foreach (var step in Steps("play"))
        {
            var others = step.GetProperty("others");
            string? said = null;
            for (var turn = 0; turn < 4; turn++)
            {
                var seat = state.CurrentPlayerSeat;
                if (seat != PlayerSeat.South)
                {
                    tricks.PlayCard(state, seat, Parse(others.GetProperty(seat.ToString()).GetString()!));
                    continue;
                }
                var hand = state.GetPlayer(seat).Hand;
                var legal = tricks.GetLegalCards(state, seat);
                var accepted = Cards(step.GetProperty("accept")).Where(hand.Contains).ToArray();
                Assert.That(accepted, Is.Not.Empty.And.SubsetOf(legal), Title(step));
                var explained = accepted.ToList();
                foreach (var wrong in step.GetProperty("wrong").EnumerateArray())
                {
                    var forbidden = wrong.TryGetProperty("illegal", out var flag) && flag.GetBoolean();
                    foreach (var card in Cards(wrong.GetProperty("cards")).Where(hand.Contains))
                    {
                        Assert.That(legal.Contains(card), Is.EqualTo(!forbidden), $"{Title(step)}: {card}");
                        explained.Add(card);
                    }
                }
                Assert.That(explained, Is.EquivalentTo(hand), $"{Title(step)}: every card has an answer");

                var play = accepted[0];
                if (accepted.Length > 1) play = accepted[(choices >> next++) & 1];
                var claims = announcements.GetAvailableAnnouncements(state, seat);
                var belote = announcements.CanDeclareBelote(state, seat, play);
                said = claims.Count > 0 ? "Терца" : belote ? "Белот" : null;
                if (claims.Count > 0) Assert.That(claims.Select(claim => claim.Points), Is.EqualTo(new[] { _lesson.GetProperty("score").GetProperty("declarations").GetInt32() }));
                tricks.PlayCard(state, seat, play, belote, claims);
            }
            Assert.That(said, Is.EqualTo(step.TryGetProperty("announce", out var announce) ? announce.GetString() : null), Title(step));
            Assert.That(state.CurrentPlayerSeat.ToString(), Is.EqualTo(step.GetProperty("winner").GetString()), Title(step));
        }

        Assert.That(next, Is.EqualTo(3), "the lesson has three free choices");
        Assert.That(state.Phase, Is.EqualTo(GamePhase.Scoring));
        var result = new ScoringService(new RuseScoringRules()).Score(state);
        var score = _lesson.GetProperty("score");
        int[] Pair(string name) => [.. score.GetProperty(name).EnumerateArray().Select(item => item.GetInt32())];
        Assert.Multiple(() =>
        {
            Assert.That(result.ContractMade);
            Assert.That(new[] { result.NorthSouthRawPoints, result.WestEastRawPoints }, Is.EqualTo(Pair("total")));
            Assert.That(new[] { result.NorthSouthDelta, result.WestEastDelta }, Is.EqualTo(Pair("written")));
            Assert.That(Pair("cards"), Is.EqualTo(new[] { Pair("total")[0] - score.GetProperty("declarations").GetInt32() - score.GetProperty("belote").GetInt32(), Pair("total")[1] }));
            Assert.That(result.NorthSouthBreakdown, Is.EqualTo(new TeamScoreBreakdown(Pair("cards")[0] - 10, 10,
                score.GetProperty("belote").GetInt32(), score.GetProperty("declarations").GetInt32(), 0, 0)));
        });
    }

    [Test]
    public void TheQuestionsAboutCardsHaveTheRightAnswers()
    {
        foreach (var step in Steps("pick"))
        {
            var contract = Enum.Parse<ContractType>(step.GetProperty("trump").GetString()!);
            var ranked = Cards(step.GetProperty("cards")).OrderByDescending(card => CardRules.GetStrength(card, contract)).ToArray();
            Assert.That(ranked[step.GetProperty("place").GetInt32() - 1], Is.EqualTo(Parse(step.GetProperty("answer").GetString()!)), Title(step));
        }
        var points = _lesson.GetProperty("points");
        foreach (var (list, suit) in new[] { ("trump", Suit.Hearts), ("plain", Suit.Spades) })
        {
            var shown = points.GetProperty(list).EnumerateObject().ToArray();
            Assert.That(shown, Has.Length.EqualTo(8));
            foreach (var item in shown)
                Assert.That(item.Value.GetInt32(), Is.EqualTo(CardPointValues.GetPoints(new Card(suit, ParseRank(item.Name)), ContractType.Hearts)), $"{list} {item.Name}");
        }
        Assert.That(points.GetProperty("lastTrick").GetInt32(), Is.EqualTo(new RuseScoringOptions().LastTrickBonus));
    }
}
