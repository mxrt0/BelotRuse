namespace BelotRuse.Game.Scoring;

public sealed record TeamScoreBreakdown(
    int CardPoints,
    int LastTrickPoints,
    int BelotePoints,
    int AnnouncementPoints,
    int CapotPoints,
    int FourAcesPoints);
