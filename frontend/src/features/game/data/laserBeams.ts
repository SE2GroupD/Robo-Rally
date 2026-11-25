import type { LaserBeamDto } from '../../../../../../../../Downloads/frontend-reboot-changed-files/features/game/types/GameStateDto.ts';

/** The names of the robots that `shooterId`'s laser hit in the beams being replayed. */
export function shotBy(beams: LaserBeamDto[] | undefined, shooterId: string, nameOf: (playerId: string) => string): string[] {
  return (beams ?? [])
    .filter((beam) => beam.shooterPlayerId === shooterId && beam.hitPlayerId)
    .map((beam) => nameOf(beam.hitPlayerId!));
}

/** The names of the robots whose lasers hit `targetId` in the beams being replayed (board lasers have no shooter). */
export function hitBy(beams: LaserBeamDto[] | undefined, targetId: string, nameOf: (playerId: string) => string): string[] {
  return (beams ?? [])
    .filter((beam) => beam.hitPlayerId === targetId && beam.shooterPlayerId)
    .map((beam) => nameOf(beam.shooterPlayerId!));
}

/** The colour a robot's beam is drawn in (comma syntax, which three.js can also parse): the robot's own hue, so everyone can see which robot shot which. */
export function beamColor(hue: number | undefined): string | undefined {
  return hue === undefined ? undefined : `hsl(${hue}, 95%, 58%)`;
}
