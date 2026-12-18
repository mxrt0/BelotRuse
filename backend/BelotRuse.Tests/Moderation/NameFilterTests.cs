using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using NUnit.Framework;

namespace BelotRuse.Tests.Moderation;

public sealed class NameFilterTests
{
    [TestCase("Путката")]
    [TestCase("пИчКа")]
    [TestCase("putka")]
    [TestCase("pi4ka")]
    [TestCase("Ебан")]
    [TestCase("ebaTiMamata")]
    [TestCase("Мамка ти")]
    [TestCase("курва123")]
    [TestCase("shibaniq")]
    [TestCase("FUCK")]
    [TestCase("f.u.c.k")]
    [TestCase("f u c k off")]
    [TestCase("fuuuuck")]
    [TestCase("xXfuckXx")]
    [TestCase("sh1t")]
    [TestCase("b!tch")]
    [TestCase("Hitler")]
    [TestCase("motherfucker")]
    public void OffensiveNamesAreCaught(string name) => Assert.That(NameFilter.IsOffensive(name), Is.True);

    [TestCase("Ана")]
    [TestCase("Боби 7")]
    [TestCase("Небесна")]          // contains "ебе"
    [TestCase("Ребека")]
    [TestCase("Nazim")]
    [TestCase("Shiba Inu")]
    [TestCase("Hue")]
    [TestCase("Ebert")]
    [TestCase("Scunthorpe")]
    [TestCase("cocktail")]
    [TestCase("Dickens")]
    [TestCase("Night wolf")]
    [TestCase("Хебанова")]
    [TestCase("Копеле")]
    [TestCase("Шиитаке")]
    [TestCase("shiitake")]
    [TestCase("Асо купа")]
    [TestCase("Масата на Иван")]
    [TestCase("assassin")]
    public void OrdinaryNamesPass(string name) => Assert.That(NameFilter.IsOffensive(name), Is.False);

    [Test]
    public void EveryPlaceANameIsSetUsesTheFilter()
    {
        Assert.Multiple(() =>
        {
            Assert.That(() => RoomNames.Normalize("Масата на f.u.c.k"), Throws.ArgumentException);
            Assert.That(RoomNames.Normalize("Масата на Иван"), Is.EqualTo("Масата на Иван"));
            Assert.That(NameFilter.Check("Ана"), Is.EqualTo("Ана"));
            Assert.That(() => NameFilter.Check("putka"), Throws.ArgumentException.With.Message.EqualTo(NameFilter.Rejected));

            var (profile, error) = ProfileRules.Parse("""{"displayName":"pi4ka","settings":{"sound":true,"vibration":true,"ascending":false,"felt":"green","cardBack":"blue"}}""");
            Assert.That(profile, Is.Null);
            Assert.That(error, Is.EqualTo(NameFilter.Rejected));
        });
    }
}
