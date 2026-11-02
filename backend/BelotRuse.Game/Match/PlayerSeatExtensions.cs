namespace BelotRuse.Game.Match;

public static class PlayerSeatExtensions
{
    public static PlayerSeat NextCounterClockwise(this PlayerSeat seat)
    {
        return (PlayerSeat)(((int)seat + 1) % 4);
    }

    public static PlayerSeat GetPartner(this PlayerSeat seat)
    {
        return (PlayerSeat)(((int)seat + 2) % 4);
    }

    public static TeamId GetTeam(this PlayerSeat seat)
    {
        return seat is PlayerSeat.North or PlayerSeat.South
            ? TeamId.NorthSouth
            : TeamId.WestEast;
    }
}