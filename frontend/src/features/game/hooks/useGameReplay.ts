import { useEffect, useRef, useState } from 'react';
import type { BoardStateDto, ResolutionPhase, RobotStateDto, TurnResolutionDto } from '../types/GameStateDto';
import type { CardType } from '../types/CardType';
import { playSound } from './useSound';

/** What the replay is showing right now: the register, its phase, and the cards robots just played. */
export interface Playback {
  registerNumber: number;
  phase: ResolutionPhase;
  cards: Record<string, CardType>;
}

const STEP_DELAY_MS = 350;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Tiles a robot passes through going from `from` to `to` (straight lines only,
// which holds for a single card, belt step or push).
function tilesBetween(from: { x: number; y: number }, to: { x: number; y: number }) {
  const tiles: { x: number; y: number }[] = [];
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

/**
 * Turns the server's state into what to draw. When a new round resolves, it
 * replays the server's results phase by phase (card, belts, push panels) as an
 * animation; otherwise it just mirrors the server's robots. A round that stops
 * for a choice is replayed up to the stop, and the rest once it carries on.
 * It never computes game rules.
 */
export function useGameReplay(state: BoardStateDto | null) {
  const [progressState, setProgressState] = useState<BoardStateDto | null>(null);
  const [robots, setRobots] = useState<RobotStateDto[]>([]);
  const [isReplaying, setIsReplaying] = useState(false);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const animatedRound = useRef<number | null>(null);
  const animatedSteps = useRef(0);
  const replaying = useRef(false);
  const mounted = useRef(true);
  const latestState = useRef<BoardStateDto | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    latestState.current = state;
    if (!state || replaying.current) return;
    const resolution = state.lastResolution;

    // First load (or page refresh): show the current state, don't replay history.
    if (animatedRound.current === null) {
      animatedRound.current = resolution?.round ?? 0;
      animatedSteps.current = resolution?.steps.length ?? 0;
      setRobots(state.robots);
      setProgressState(state);
      return;
    }

    // A round stopped for a choice comes back with the same number and more steps.
    const resumed = resolution?.round === animatedRound.current && resolution.steps.length > animatedSteps.current;
    if (resolution && (resolution.round > animatedRound.current || resumed)) {
      const fromStep = resumed ? animatedSteps.current : 0;
      animatedRound.current = resolution.round;
      animatedSteps.current = resolution.steps.length;
      replaying.current = true;
      setIsReplaying(true);
      void replay(resolution, fromStep).finally(() => {
        replaying.current = false;
        if (!mounted.current) return;
        setRobots(latestState.current?.robots ?? []); // settle on the server's final state
        setProgressState(latestState.current);
        setPlayback(null);
        setIsReplaying(false);
      });
      return;
    }

    setRobots(state.robots);
    setProgressState(state);

    async function replay(played: TurnResolutionDto, fromStep: number) {
      // Every register ends with all robots in it, so a resumed replay starts where the last one left them.
      const start = fromStep === 0 ? played.startingRobots : played.steps[fromStep - 1].phases.at(-1)!.robots;
      const current = new Map(start.map(({ playerId, x, y, direction }) => [playerId, { playerId, x, y, direction }]));
      setRobots([...current.values()].map((r) => ({ ...r })));
      await sleep(STEP_DELAY_MS);

      for (const step of played.steps.slice(fromStep)) {
        for (const phase of step.phases) {
          const cards = Object.fromEntries(phase.robots.flatMap((s) => (s.card ? [[s.playerId, s.card]] : [])));
          setPlayback({ registerNumber: step.registerNumber, phase: phase.phase, cards });
          const paths = phase.robots.map((s) => ({
            step: s,
            tiles: tilesBetween(current.get(s.playerId) ?? s, s),
          }));
          const frames = Math.max(1, ...paths.map((p) => p.tiles.length));
          for (let frame = 0; frame < frames; frame++) {
            const moving = paths.some(({ step: s }) => {
              const previous = current.get(s.playerId) ?? s;
              return previous.x !== s.x || previous.y !== s.y || previous.direction !== s.direction;
            });
            if (moving) playSound('step');
            for (const { step: s, tiles } of paths) {
              const tile = tiles[Math.min(frame, tiles.length - 1)] ?? { x: s.x, y: s.y };
              current.set(s.playerId, { playerId: s.playerId, x: tile.x, y: tile.y, direction: s.direction });
            }
            if (!mounted.current) return;
            setRobots([...current.values()].map((r) => ({ ...r })));
            await sleep(STEP_DELAY_MS);
          }
        }
      }
    }
  }, [state]);

  return {
    robots,
    progressState,
    isReplaying,
    playback,
    /** The round the player may program now, or null while a replay is playing. */
    programmingRound: isReplaying || !state ? null : state.round,
  };
}
