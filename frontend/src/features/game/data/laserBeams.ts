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

/** Where the barrels end along a board laser's local z axis (the emitter's lenses; it fires towards -z). */
export const BOARD_MUZZLE_Z = 0.225;
/** A robot's beam starts just in front of the robot, which stands on the middle of its tile. */
export const ROBOT_MUZZLE_Z = -0.3;

/** True for a beam fired by a robot, false for a board laser. */
export const firedByRobot = (beam: LaserBeamDto) => Boolean(beam.shooterPlayerId);

/** How far, in tiles from the laser's own centre, the beam reaches along its direction. */
export function beamReach(beam: LaserBeamDto) {
  const length = Math.abs(beam.endX - beam.x) + Math.abs(beam.endY - beam.y);
  // A beam that hit a robot ends at the middle of its tile; one stopped by a wall, the antenna or the edge, at the tile's edge.
  return length + (beam.hitPlayerId ? 0 : 0.5);
}

/** The length of the drawn beam: from the barrel (or the front of the shooting robot) to the end of the beam. */
export function beamLength(beam: LaserBeamDto) {
  return (firedByRobot(beam) ? ROBOT_MUZZLE_Z : BOARD_MUZZLE_Z) + beamReach(beam);
}
