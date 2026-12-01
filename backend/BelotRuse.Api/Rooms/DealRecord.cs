namespace BelotRuse.Api.Rooms;

// One line of the match scoresheet. Team values are North/South and West/East;
// totals are the match score after this deal.
public sealed record DealRecord(
    int Number,
    string DealerSeat,
    string Contract,
    string CallerSeat,
    int Multiplier,
    string Outcome,
    bool IsCapot,
    int NorthSouthDelta,
    int WestEastDelta,
    int NorthSouthKertik,
    int WestEastKertik,
    int HangingPointsAdded,
    int HangingPointsAwarded,
    string? HangingAwardedTo,
    int NorthSouthTotal,
    int WestEastTotal,
    int PendingHangingPoints);
