import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BoardStateDto, LaserBeamDto, ResolutionPhase, RobotStateDto, TurnResolutionDto } from '../types/GameStateDto';
import type { CardType } from '../types/CardType';
import { playSound } from './useSound';

/** What the replay is showing right now: the register, its phase, and the cards robots just played. */
export interface Playback {
  registerNumber: number;
  phase: ResolutionPhase;
  cards: Record<string, CardType>;
  /** The card played in place of a SPAM, Trojan Horse or Again that followed a Trojan Horse, by player. */
  replacements?: Record<string, CardType>;
  /** SPAM cards each player received in this phase. */
  damage?: Record<string, number>;
  /** Players whose robot rebooted in this phase (a fall, or a Worm). */
  rebooted?: string[];
  /** The board lasers firing in this phase. */
  beams?: LaserBeamDto[];
}

/** What a robot is doing besides standing or driving: dropping out of sight, or arriving from above. */
export type RobotFx = 'falling' | 'dropping';

const FALL_MS = 700;
const DROP_MS = 950;
/** A beam is on screen for this long, a little longer than a normal step. */
const BEAM_MS = 650;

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

function sameRobotPositions(left: RobotStateDto[], right: RobotStateDto[]) {
  if (left.length !== right.length) return false;
  const positions = new Map(right.map((robot) => [robot.playerId, robot]));
  return left.every((robot) => {
    const other = positions.get(robot.playerId);
    return other?.x === robot.x && other.y === robot.y && other.direction === robot.direction;
  });
}

/**
 * Turns the server's state into what to draw. When a new round resolves, it
 * replays the server's results phase by phase (card, belts, push panels, gears, lasers) as an
 * animation; otherwise it just mirrors the server's robots. A round that stops
 * for a choice is replayed up to the stop, and the rest once it carries on.
 * It never computes game rules.
 */
export function useGameReplay(state: BoardStateDto | null) {
  const [progressState, setProgressState] = useState<BoardStateDto | null>(null);
  const [robots, setRobots] = useState<RobotStateDto[]>([]);
  const visibleRobots = useRef<RobotStateDto[]>([]);
  const [isReplaying, setIsReplaying] = useState(false);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [robotFx, setRobotFx] = useState<Record<string, RobotFx>>({});
  const [cursor, setCursor] = useState<{ replay: TurnResolutionDto; register: number; stepsPlayed: number } | null>(null);
  const animatedRound = useRef<number | null>(null);
  const animatedSteps = useRef(0);
  const [shown, setShown] = useState<{ round: number; steps: number } | null>(null);
  const replaying = useRef(false);
  const skipReplay = useRef(false);
  const mounted = useRef(true);
  const latestState = useRef<BoardStateDto | null>(state);
  const showRobots = useCallback((next: RobotStateDto[]) => {
    visibleRobots.current = next;
    setRobots(next);
  }, []);

  // Async replay work must see the newest committed state before passive replay effects run.
  useLayoutEffect(() => {
    latestState.current = state;
  }, [state]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    // Another player may have finished the animation and submitted the next
    // program already. Do not keep this player watching while their time runs.
    if (replaying.current) {
      if (state.programmingDeadline) skipReplay.current = true;
      return;
    }
    const resolution = state.lastResolution;

    // First load (or page refresh): show the current state, don't replay history.
    if (animatedRound.current === null) {
      animatedRound.current = resolution?.round ?? 0;
      animatedSteps.current = resolution?.steps.length ?? 0;
      setShown({ round: animatedRound.current, steps: animatedSteps.current });
      showRobots(state.robots);
      setProgressState(state);
      return;
    }

    // A round stopped for a choice comes back with the same number and more steps.
    const resumed = resolution?.round === animatedRound.current && resolution.steps.length > animatedSteps.current;
    if (resolution && (resolution.round > animatedRound.current || resumed) && !state.programmingDeadline) {
      const fromStep = resumed ? animatedSteps.current : 0;
      animatedRound.current = resolution.round;
      animatedSteps.current = resolution.steps.length;
      setShown({ round: resolution.round, steps: resolution.steps.length });
      replaying.current = true;
      skipReplay.current = false;
      setIsReplaying(true);
      void playUpdates(resolution, fromStep).finally(() => {
        replaying.current = false;
        skipReplay.current = false;
        if (!mounted.current) return;
        const settled = latestState.current?.lastResolution;
        if (settled) setShown({ round: settled.round, steps: settled.steps.length });
        showRobots(latestState.current?.robots ?? []); // settle on the server's final state
        setProgressState(latestState.current);
        setPlayback(null);
        setCursor(null);
        setRobotFx({});
        setIsReplaying(false);
      });
      return;
    }

    if (resolution && state.programmingDeadline) {
      animatedRound.current = resolution.round;
      animatedSteps.current = resolution.steps.length;
      setShown({ round: resolution.round, steps: resolution.steps.length });
    }

    showRobots(state.robots);
    setProgressState(state);

    // A choice can be answered on another client while this one is still animating.
    async function playUpdates(played: TurnResolutionDto, fromStep: number) {
      await replay(played, fromStep);
      if (skipReplay.current) return;
      const next = latestState.current?.lastResolution;
      if (!mounted.current || !next) return;
      const sameRound = next.round === played.round;
      if (next.round > played.round || (sameRound && next.steps.length > played.steps.length)) {
        animatedRound.current = next.round;
        animatedSteps.current = next.steps.length;
        setShown({ round: next.round, steps: next.steps.length });
        await playUpdates(next, sameRound ? played.steps.length : 0);
      }
    }

    async function replay(played: TurnResolutionDto, fromStep: number) {
      // Every register ends with all robots in it, so a resumed replay starts where the last one left them.
      const start = fromStep === 0 ? played.startingRobots : played.steps[fromStep - 1].phases.at(-1)!.robots;
      const authoritative = latestState.current?.robots ?? [];
      // A delayed replay can arrive after its authoritative end position is already on screen. Rewinding to
      // startingRobots here produces the brief backwards teleport; the replay is obsolete for this client.
      if (
        visibleRobots.current.length > 0 &&
        sameRobotPositions(visibleRobots.current, authoritative) &&
        !sameRobotPositions(visibleRobots.current, start)
      ) {
        return;
      }
      const current = new Map(start.map(({ playerId, x, y, direction }) => [playerId, { playerId, x, y, direction }]));
      showRobots([...current.values()].map((r) => ({ ...r })));
      let register = played.steps[fromStep]?.registerNumber ?? played.revealedRegisters?.length ?? 0;
      setCursor({ replay: played, register, stepsPlayed: fromStep });
      await sleep(STEP_DELAY_MS);

      for (let index = fromStep; index < played.steps.length; index++) {
        if (!mounted.current || skipReplay.current) return;
        const step = played.steps[index];
        if (step.registerNumber !== register && played.revealedRegisters) {
          register = step.registerNumber;
          setCursor({ replay: played, register, stepsPlayed: index });
          await sleep(STEP_DELAY_MS);
        }
        for (const phase of step.phases) {
          const cards = Object.fromEntries(phase.robots.flatMap((s) => (s.card ? [[s.playerId, s.card]] : [])));
          const replacements = Object.fromEntries(
            phase.robots.flatMap((s) => (s.replacement ? [[s.playerId, s.replacement]] : [])),
          );
          const damage = Object.fromEntries(phase.robots.flatMap((s) => (s.damageTaken ? [[s.playerId, s.damageTaken]] : [])));
          const rebooted = phase.robots.filter((s) => s.rebooted).map((s) => s.playerId);
          const beams = phase.beams ?? [];
          if (!mounted.current || skipReplay.current) return;
          if (phase.phase === 'CARD') setCursor({ replay: played, register, stepsPlayed: index + 1 });
          setPlayback({
            registerNumber: step.registerNumber,
            phase: phase.phase,
            cards,
            replacements,
            damage,
            rebooted,
            ...(beams.length ? { beams } : {}),
          });
          const paths = phase.robots.map((s) => {
            const previous = current.get(s.playerId) ?? s;
            // A robot that falls first slides to the pit (or over the edge); the jump to its reboot space
            // comes after the fall. Without a fall position it stays where it was until then.
            const fellInto = s.rebooted && s.fellX != null && s.fellY != null ? { x: s.fellX, y: s.fellY } : null;
            return {
              step: s,
              tiles: s.rebooted ? (fellInto ? tilesBetween(previous, fellInto) : []) : tilesBetween(previous, s),
            };
          });
          const frames = Math.max(1, ...paths.map((p) => p.tiles.length));
          for (let frame = 0; frame < frames; frame++) {
            if (!mounted.current || skipReplay.current) return;
            const moving = paths.some(({ step: s }) => {
              const previous = current.get(s.playerId) ?? s;
              return previous.x !== s.x || previous.y !== s.y || previous.direction !== s.direction;
            });
            if (moving) playSound('step');
            for (const { step: s, tiles } of paths) {
              const tile = tiles[Math.min(frame, tiles.length - 1)] ?? current.get(s.playerId) ?? { x: s.x, y: s.y };
              current.set(s.playerId, { playerId: s.playerId, x: tile.x, y: tile.y, direction: s.direction });
            }
            if (!mounted.current || skipReplay.current) return;
            showRobots([...current.values()].map((r) => ({ ...r })));
            await sleep(STEP_DELAY_MS);
          }

          const fallen = phase.robots.filter((s) => s.rebooted);
          if (fallen.length) {
            // The robot drops out of sight, then falls out of the sky onto its reboot token (or start space).
            if (!mounted.current || skipReplay.current) return;
            setRobotFx(Object.fromEntries(fallen.map((s) => [s.playerId, 'falling' as const])));
            await sleep(FALL_MS);
            if (!mounted.current || skipReplay.current) return;
            for (const s of fallen) current.set(s.playerId, { playerId: s.playerId, x: s.x, y: s.y, direction: s.direction });
            if (!mounted.current) return;
            showRobots([...current.values()].map((r) => ({ ...r })));
            setRobotFx(Object.fromEntries(fallen.map((s) => [s.playerId, 'dropping' as const])));
            await sleep(DROP_MS);
            setRobotFx({});
          }
          if (beams.length) await sleep(BEAM_MS - STEP_DELAY_MS);
        }
      }
    }
  }, [state, showRobots]);

  // A resolution that has arrived but not started playing yet still counts as replaying, so nothing treats the
  // activation as over before the animation has been shown.
  const latest = state?.lastResolution;
  const unplayed =
    !!state &&
    !!latest &&
    !!shown &&
    !state.programmingDeadline &&
    (latest.round > shown.round || (latest.round === shown.round && latest.steps.length > shown.steps));
  const replayingNow = isReplaying || unplayed;
  const paused = !replayingNow && progressState?.pendingChoices.length ? progressState : null;
  const visibleReplay = cursor?.replay ?? paused?.lastResolution;
  const revealed = visibleReplay?.revealedRegisters?.slice(0, cursor?.register);
  const replacements: Record<string, CardType>[] = (revealed ?? []).map(() => ({}));
  for (const step of visibleReplay?.steps.slice(0, cursor?.stepsPlayed) ?? []) {
    const register = replacements[step.registerNumber - 1];
    if (!register) continue;
    for (const phase of step.phases) {
      for (const robot of phase.robots) {
        if (robot.replacement) register[robot.playerId] = robot.replacement;
      }
    }
  }
  // A routine drawn for damage is known before the robot finishes its CARD step.
  const previousChoices = progressState?.round === visibleReplay?.round ? progressState?.pendingChoices : undefined;
  for (const choice of previousChoices ?? []) {
    const original = revealed?.[choice.registerNumber - 1]?.[choice.playerId];
    if (original && choice.card && original !== choice.card) {
      replacements[choice.registerNumber - 1][choice.playerId] = choice.card;
    }
  }

  return {
    revealed,
    replacements,
    robots,
    progressState,
    isReplaying: replayingNow,
    playback,
    /** Robots that are falling or dropping in right now, by player. */
    robotFx,
    /** The round the player may program now, or null while a replay is playing. */
    programmingRound: replayingNow || !state ? null : state.round,
  };
}
