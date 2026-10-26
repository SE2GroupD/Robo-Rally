/** Shows a player together with their robot, e.g. "Lars – Smash Bot". */
export function playerLabel(player: { playerName: string; robotName?: string | null }): string {
  return player.robotName ? `${player.playerName} – ${player.robotName}` : player.playerName;
}
