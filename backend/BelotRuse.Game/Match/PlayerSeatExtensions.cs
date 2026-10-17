namespace BelotRoom.Game.Match;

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
}