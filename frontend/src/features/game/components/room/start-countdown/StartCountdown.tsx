import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../../../../utils/cn';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

const NUMBERS = ['3', '2', '1'];
/** Each number holds long enough to read on its own, but keeps the count lively. */
export const COUNTDOWN_STEP_MS = 800;
/** How long "GO!" stays up before it bursts away and the game is shown. */
const GO_HOLD_MS = 1050;

const KICKER = 'm-0 text-sm font-black uppercase tracking-[0.4em] text-metal-light';
/** Countdown numbers and GO! in polished hazard-yellow metal, lit from above. */
const METAL =
  'bg-linear-to-b from-[#fff8dc] via-hazard to-[#a8740f] bg-clip-text font-mono leading-none font-black text-transparent drop-shadow-[0_0_22px_rgba(246,201,69,0.55)]';
const NUMBER = cn(METAL, 'text-[9rem]');
const METAL_NUMBER = cn(METAL, 'relative text-[7.5rem]');
/** Every beat sits in the same spot, so nothing shifts as one gives way to the next. */
const STAGE = 'grid h-[9rem] place-items-center';
const AREA = '[grid-area:1/1]';
const READY =
  'block font-mono text-6xl leading-none font-black uppercase tracking-wide text-white drop-shadow-[0_0_24px_rgba(255,255,255,0.35)]';

/**
 * A full-screen 3, 2, 1 shown to every pilot as the battle starts, ending on "Are you ready?" as the screen
 * dips to black. The game screen carries that question on (see BattleIntro) until its board is drawn.
 * It is rendered into the page body, because the blurred menu panel would otherwise pin it to the panel.
 */
export function StartCountdown({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => (step < NUMBERS.length ? setStep(step + 1) : onDone()), COUNTDOWN_STEP_MS);
    return () => clearTimeout(timer);
  }, [step, onDone]);

  const asking = step === NUMBERS.length;
  // The beat that just ended fades out underneath the new one, so there is never a hard cut.
  const beats = step === 0 ? [0] : [step - 1, step];

  return createPortal(
    <output
      aria-live="assertive"
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/75 backdrop-blur-sm',
        asking ? 'countdown-exit' : 'countdown-enter',
      )}
    >
      <p className={KICKER}>Battle starting</p>
      <span className={STAGE}>
        {beats.map((beat) => {
          const leaving = beat !== step;
          return beat === NUMBERS.length ? (
            <span key={beat} className={cn('countdown-ask', READY, AREA)}>
              Are you ready?
            </span>
          ) : (
            <span
              key={beat}
              aria-hidden={leaving || undefined}
              className={cn('grid place-items-center', AREA, leaving ? 'countdown-leave' : 'countdown-pop')}
            >
              <CountdownRing />
              <span className={cn(METAL_NUMBER, AREA)}>{NUMBERS[beat]}</span>
            </span>
          );
        })}
      </span>
    </output>,
    document.body,
  );
}

/** A dial around each number that drains as its second runs out, with a shockwave as the number lands. */
function CountdownRing() {
  return (
    <>
      <span aria-hidden="true" className={cn('countdown-tick h-40 w-40 rounded-full border-2 border-hazard', AREA)} />
      <svg aria-hidden="true" viewBox="0 0 100 100" className={cn('h-40 w-40 -rotate-90', AREA)}>
        <circle cx="50" cy="50" r="46" fill="none" strokeWidth="2" className="stroke-white/10" />
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          className="countdown-arc stroke-hazard drop-shadow-[0_0_6px_rgba(246,201,69,0.8)]"
          style={{ animationDuration: `${COUNTDOWN_STEP_MS}ms` }}
        />
      </svg>
    </>
  );
}

/** The countdown's last frame, kept on screen while the lobby hands over to the game screen. */
export function ReadyHold() {
  return createPortal(
    <div aria-hidden="true" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black">
      <p className={KICKER}>Battle starting</p>
      <span className={STAGE}>
        <span className={cn(READY, AREA)}>Are you ready?</span>
      </span>
    </div>,
    document.body,
  );
}

type IntroPhase = 'asking' | 'go' | 'release';

interface BattleIntroProps {
  /** The board is drawn (or will not be), so the question can be answered. */
  ready: boolean;
  /** "GO!" has had its moment: show the game now. */
  onGo: () => void;
}

/**
 * Picks up exactly where the countdown stopped: "Are you ready?" in the dark for as long as the board needs.
 * Once it is drawn, the question collapses, "GO!" slams in with a shockwave, and then bursts away as the
 * game rises behind it.
 */
export function BattleIntro({ ready, onGo }: BattleIntroProps) {
  const still = usePrefersReducedMotion();
  const [released, setReleased] = useState(false);
  const phase: IntroPhase = !ready ? 'asking' : released ? 'release' : 'go';

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(
      () => {
        setReleased(true);
        onGo();
      },
      still ? GO_HOLD_MS / 3 : GO_HOLD_MS,
    );
    return () => clearTimeout(timer);
  }, [ready, still, onGo]);

  return createPortal(
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black',
        phase === 'release' && 'go-release',
      )}
    >
      {phase !== 'asking' && <span className="intro-flash absolute inset-0" />}
      <p className={KICKER}>Battle starting</p>
      <span className={STAGE}>
        <span className={cn(READY, AREA, phase !== 'asking' && 'intro-ask-out')}>Are you ready?</span>
        {phase !== 'asking' && (
          <>
            <span className={cn('intro-shockwave h-40 w-40 rounded-full border-4 border-hazard', AREA)} />
            <span className={cn(NUMBER, AREA, phase === 'go' ? 'intro-go-in' : 'intro-go-out')}>GO!</span>
          </>
        )}
      </span>
    </div>,
    document.body,
  );
}
