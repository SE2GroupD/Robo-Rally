import type { MapLayoutData } from './MapLayout';
import type { CardType } from './CardType';
import type { Direction } from './Board';

export interface RobotStateDto {
  playerId: string;
  x: number;
  y: number;
  direction: Direction;
}

export type ResolutionPhase = 'CARD' | 'EXPRESS_BELT' | 'BELT' | 'PUSH_PANEL' | 'GEAR';

export interface CheckpointEventDto {
  playerId: string;
  checkpointNumber: number;
}

// `card` is only set in the CARD phase.
export interface RobotStepDto extends RobotStateDto {
  card: CardType | null;
}

// Every robot's state right after one phase of a register.
export interface PhaseStepDto {
  phase: ResolutionPhase;
  robots: RobotStepDto[];
  checkpointEvents?: CheckpointEventDto[];
}

export interface RegisterStepDto {
  registerNumber: number;
  phases: PhaseStepDto[];
}

export interface TurnResolutionDto {
  round: number;
  startingRobots: RobotStateDto[];
  steps: RegisterStepDto[];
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
}

// A player the round is stopped for: the card that needs a choice and what they can pick.
export interface PendingChoiceDto {
  playerId: string;
  registerNumber: number;
  card: CardType;
  options: CardType[];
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
  checkpointProgress: CheckpointProgressDto[];
  totalCheckpoints: number;
  lastResolution: TurnResolutionDto | null;
  /** Immutable completed rounds, in the order they occurred. */
  matchReplay?: TurnResolutionDto[];
  pendingChoices: PendingChoiceDto[];
}

export interface WinnerDto {
  playerId: string;
}
