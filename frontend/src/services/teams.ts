// Players read the score as "us" and "them"; spectators get the partnerships' names instead.
export function teamLabels(spectator: boolean | undefined): readonly [string, string] {
    return spectator ? ["С–Ю", "З–И"] : ["Ние", "Вие"];
}
