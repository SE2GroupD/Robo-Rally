import type { MapLayoutData } from './MapLayout';
import type { CardType } from './CardType.ts';
import type { Direction } from './Board.ts';

export interface RobotStateDto {
  playerId: string;
  x: number;
  y: number;
  direction: Direction;
}

export type ResolutionPhase = 'CARD' | 'EXPRESS_BELT' | 'BELT' | 'PUSH_PANEL' | 'GEAR' | 'BOARD_LASER' | 'ROBOT_LASER';

export interface CheckpointEventDto {
  playerId: string;
  checkpointNumber: number;
}

// `card` is only set in the CARD phase. The optional fields are absent from older servers.
export interface RobotStepDto extends RobotStateDto {
  card: CardType | null;
  /**
   * The card played in place of a SPAM or TROJAN_HORSE `card`, or of an AGAIN that followed a Trojan Horse (null if
   * the deck had none to play). It is WORM when a Worm was drawn: that reboots the robot too.
   */
  replacement?: CardType | null;
  /** SPAM cards the robot received in this phase (a reboot, a laser). */
  damageTaken?: number;
  /** The robot was put back on a reboot token or start space: it fell off the board or into a pit, or a Worm activated. */
  rebooted?: boolean;
  /** The pit or off-board space the robot fell into; may lie outside the map. Absent when a Worm caused the reboot. */
  fellX?: number | null;
  fellY?: number | null;
}

/**
 * A board laser firing: from its tile (x, y) in `direction` to the last tile of its beam (endX, endY), which is the
 * tile of the robot it hit or the last open tile before a wall, the antenna or the board edge.
 */
export interface LaserBeamDto {
  x: number;
  y: number;
  direction: Direction;
  endX: number;
  endY: number;
  beams: number;
  hitPlayerId: string | null;
  /** The robot that fired it; null or absent for a board laser. */
  shooterPlayerId?: string | null;
}

// Every robot's state right after one phase of a register. `beams` are the lasers that fired (BOARD_LASER phase).
export interface PhaseStepDto {
  phase: ResolutionPhase;
  robots: RobotStepDto[];
  checkpointEvents?: CheckpointEventDto[];
  beams?: LaserBeamDto[];
}

export interface RegisterStepDto {
  registerNumber: number;
  phases: PhaseStepDto[];
}

export interface TurnResolutionDto {
  round: number;
  startingRobots: RobotStateDto[];
  steps: RegisterStepDto[];
  /** One map of programmed cards per opened register, starting at register 1. */
  revealedRegisters?: Record<string, CardType>[];
}

export interface CheckpointProgressDto {
  playerId: string;
  nextCheckpoint: number;
  completedCheckpoints: number[];
}

// Mirrors the Java Tile record's JSON (null fields are omitted by the server).
export interface TileDto {
  x: number;
  y: number;
  hasPit?: boolean;
  pit?: boolean;
  isPit?: boolean;
  walls?: { north: boolean; east: boolean; south: boolean; west: boolean } | null;
  hasAntenna?: boolean;
  antenna?: boolean;
  isAntenna?: boolean;
  isSpawnPoint?: boolean;
  spawnPoint?: boolean;
  occupyingPlayerId?: string | null;
  gear?: 'CLOCKWISE' | 'COUNTERCLOCKWISE' | 'COUNTER_CLOCKWISE' | null;
  conveyor?: { direction: Direction; isExpress?: boolean; express?: boolean } | null;
  checkpointNumber?: number | null;
  checkpoint?: number | null;
  isCheckpoint?: number | null;
  pushPanel?: { direction: Direction; activeRegisters: number[] } | null;
  laser?: { direction: Direction; beams: number } | null;
  rebootToken?: { direction: Direction } | null;
}

/** What a stopped round waits for: an interactive card's action, or the facing of a rebooted robot. */
export type ChoiceKind = 'CARD' | 'REBOOT_DIRECTION';

export type PauseVoteStatus = 'OPEN' | 'PENDING_ACTIVATION' | 'PASSED' | 'FAILED' | 'RESUMED';

export interface PauseStateDto {
  round: number;
  requestedByPlayerId: string;
  status: PauseVoteStatus;
  votes: Record<string, boolean>;
  voteEndsAtEpochMs?: number | null;
  requestedResumeAtEpochMs?: number | null;
  pauseEndsAtEpochMs?: number | null;
  resumeReadyPlayerIds: string[];
  pausedInCurrentRound: boolean;
}

// A player the round is stopped for. For a CARD choice (the default): the card that needs a choice and what they
// can pick. For REBOOT_DIRECTION: their robot rebooted, `card` is null and `directions` are the facings to pick from.
export interface PendingChoiceDto {
  playerId: string;
  registerNumber: number;
  card: CardType | null;
  options: CardType[];
  kind?: ChoiceKind;
  directions?: Direction[];
  deadline?: string | null;
  presentationId?: string | null;
}

// While a round is stopped for a choice, `lastResolution` is that round so far
// (same number as `round`) and `pendingChoices` names who it waits on.
export interface BoardStateDto {
  winner: WinnerDto | null;
  /** The race ended without a winner because fewer than 2 players are left. */
  stopped?: boolean;
  layout?: MapLayoutData;
  gameId: string;
  width: number;
  height: number;
  robots: RobotStateDto[];
  tiles: TileDto[];
  round: number;
  lockedInPlayerIds: string[];
  /** How many of the 5 registers each player has filled (5 once submitted). Only the number, never the cards. */
  registerCounts?: Record<string, number>;
  checkpointProgress: CheckpointProgressDto[];
  totalCheckpoints: number;
  lastResolution: TurnResolutionDto | null;
  /** Immutable completed rounds, in the order they occurred. */
  matchReplay?: TurnResolutionDto[];
  pendingChoices: PendingChoiceDto[];
  pauseState?: PauseStateDto | null;
  programmingDeadline?: string | null;
  timedOutChoicePlayerId?: string | null;
  timedOutChoiceCard?: CardType | null;
}

export interface WinnerDto {
  playerId: string;
}
