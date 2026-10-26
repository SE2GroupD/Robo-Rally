/** Names the robot first, then its player, e.g. "Smash Bot (Lars)". */
export function playerLabel(player: { playerName: string; robotName?: string | null }): string {
  return player.robotName ? `${player.robotName} (${player.playerName})` : player.playerName;
}
