import { useEffect, useMemo, useState } from 'react';
import type { CardType } from '../types/CardType';
import type {
  CheckpointEventDto,
  CheckpointProgressDto,
  LaserBeamDto,
  ResolutionPhase,
  RobotStateDto,
  TurnResolutionDto,
} from '../types/GameStateDto';
import { playSound } from './useSound';

export interface MatchReplayFrame {
  round: number;
  registerNumber: number | null;
  phase: ResolutionPhase | null;
  robots: RobotStateDto[];
  cards: Record<string, CardType>;
  replacements: Record<string, CardType>;
  revealedRegisters: Record<string, CardType>[];
  registerReplacements: Record<string, CardType>[];
  damage: Record<string, number>;
  rebooted: string[];
  beams: LaserBeamDto[];
  checkpointEvents: CheckpointEventDto[];
  checkpointProgress: CheckpointProgressDto[];
}

const BASE_DELAY_MS = 700;

function tilesBetween(from: RobotStateDto, to: RobotStateDto) {
  const tiles: Pick<RobotStateDto, 'x' | 'y'>[] = [];
  let { x, y } = from;
  const dx = Math.sign(to.x - x);
  const dy = Math.sign(to.y - y);
  while (x !== to.x || y !== to.y) {
    if (x !== to.x) x += dx;
    else y += dy;
    tiles.push({ x, y });
  }
  return tiles;
}

export function buildMatchReplayFrames(rounds: readonly TurnResolutionDto[]): MatchReplayFrame[] {
  const frames: MatchReplayFrame[] = [];
  const completed = new Map<string, number[]>();

  const progress = (robots: Iterable<RobotStateDto>): CheckpointProgressDto[] =>
    [...robots].map(({ playerId }) => {
      const checkpoints = completed.get(playerId) ?? [];
      return { playerId, completedCheckpoints: [...checkpoints], nextCheckpoint: checkpoints.length + 1 };
    });

  for (const round of rounds) {
    let revealedRegisters: MatchReplayFrame['revealedRegisters'] = [];
    let registerReplacements: MatchReplayFrame['registerReplacements'] = [];
    const current = new Map(round.startingRobots.map((robot) => [robot.playerId, { ...robot }]));
    frames.push({
      round: round.round,
      registerNumber: null,
      phase: null,
      robots: [...current.values()],
      cards: {},
      replacements: {},
      revealedRegisters,
      registerReplacements,
      damage: {},
      rebooted: [],
      beams: [],
      checkpointEvents: [],
      checkpointProgress: progress(current.values()),
    });

    for (const register of round.steps) {
      const index = register.registerNumber - 1;
      if (round.revealedRegisters && index >= revealedRegisters.length) {
        revealedRegisters = round.revealedRegisters.slice(0, register.registerNumber);
      }
      for (const phase of register.phases) {
        const cards = Object.fromEntries(phase.robots.flatMap((robot) => (robot.card ? [[robot.playerId, robot.card]] : [])));
        const replacements = Object.fromEntries(
          phase.robots.flatMap((robot) => (robot.replacement ? [[robot.playerId, robot.replacement]] : [])),
        );
        // A later phase can add a replacement to the same register. Keep earlier frames intact.
        const known = registerReplacements[index];
        const updates = Object.entries(replacements).filter(
          ([id, card]) => revealedRegisters[index]?.[id] && known?.[id] !== card,
        );
        if (updates.length) {
          registerReplacements = registerReplacements.slice();
          registerReplacements[index] = { ...known, ...Object.fromEntries(updates) };
        }
        const damage = Object.fromEntries(
          phase.robots.flatMap((robot) => (robot.damageTaken ? [[robot.playerId, robot.damageTaken]] : [])),
        );
        const rebooted = phase.robots.filter((robot) => robot.rebooted).map((robot) => robot.playerId);
        const paths = phase.robots.map((robot) => ({
          robot,
          tiles:
            robot.rebooted && robot.fellX != null && robot.fellY != null
              ? tilesBetween(current.get(robot.playerId) ?? robot, { ...robot, x: robot.fellX, y: robot.fellY })
              : tilesBetween(current.get(robot.playerId) ?? robot, robot),
        }));
        const frameCount = Math.max(1, ...paths.map(({ tiles }) => tiles.length));

        for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
          const isLast = frameIndex === frameCount - 1;
          for (const { robot, tiles } of paths) {
            const tile = isLast && robot.rebooted ? robot : (tiles[Math.min(frameIndex, tiles.length - 1)] ?? robot);
            current.set(robot.playerId, {
              playerId: robot.playerId,
              x: tile.x,
              y: tile.y,
              direction: isLast ? robot.direction : (current.get(robot.playerId)?.direction ?? robot.direction),
            });
          }
          const checkpointEvents = isLast ? (phase.checkpointEvents ?? []) : [];
          for (const event of checkpointEvents) {
            const checkpoints = completed.get(event.playerId) ?? [];
            if (!checkpoints.includes(event.checkpointNumber))
              completed.set(event.playerId, [...checkpoints, event.checkpointNumber]);
          }
          frames.push({
            round: round.round,
            registerNumber: register.registerNumber,
            phase: phase.phase,
            robots: [...current.values()].map((robot) => ({ ...robot })),
            cards,
            replacements,
            revealedRegisters,
            registerReplacements,
            damage: isLast ? damage : {},
            rebooted: isLast ? rebooted : [],
            beams: isLast ? (phase.beams ?? []) : [],
            checkpointEvents,
            checkpointProgress: progress(current.values()),
          });
        }
      }
    }
  }
  return frames;
}

export function useMatchReplay(rounds: readonly TurnResolutionDto[], autoStart = false) {
  const frames = useMemo(() => buildMatchReplayFrames(rounds), [rounds]);
  const [active, setActive] = useState(autoStart);
  const [playing, setPlaying] = useState(autoStart && frames.length > 1);
  const [frameIndex, setFrameIndex] = useState(0);
  const [speed, setSpeed] = useState(1);
  const frame = frames[frameIndex] ?? null;

  useEffect(() => {
    if (!active || !playing || !frames.length) return;
    if (frameIndex >= frames.length - 1) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(frameIndex + 1, frames.length - 1);
      setFrameIndex(next);
      if (next === frames.length - 1) setPlaying(false);
    }, BASE_DELAY_MS / speed);
    return () => window.clearTimeout(timer);
  }, [active, frameIndex, frames.length, playing, speed]);

  useEffect(() => {
    if (!active || !frame?.checkpointEvents.length) return;
    playSound('checkpoint');
  }, [active, frame]);

  return {
    active,
    playing,
    speed,
    frame,
    frameIndex,
    frameCount: frames.length,
    start: () => {
      setFrameIndex(0);
      setActive(true);
      setPlaying(frames.length > 1);
    },
    stop: () => {
      setPlaying(false);
      setActive(false);
    },
    togglePlaying: () => {
      if (frameIndex >= frames.length - 1) setFrameIndex(0);
      setPlaying((current) => !current || frameIndex >= frames.length - 1);
    },
    previous: () => {
      setPlaying(false);
      setFrameIndex((current) => Math.max(0, current - 1));
    },
    next: () => {
      setPlaying(false);
      setFrameIndex((current) => Math.min(frames.length - 1, current + 1));
    },
    seek: (index: number) => setFrameIndex(Math.max(0, Math.min(frames.length - 1, index))),
    setSpeed,
  };
}
