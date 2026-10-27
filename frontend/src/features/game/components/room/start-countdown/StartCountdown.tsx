import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../../../../utils/cn';

const STEPS = ['3', '2', '1', 'Go!'];
export const COUNTDOWN_STEP_MS = 700;

/**
 * A full-screen 3, 2, 1 shown to every pilot as the battle starts. It is rendered into the page body,
 * because the blurred menu panel would otherwise pin it to the panel instead of the window.
 */
export function StartCountdown({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => (step < STEPS.length - 1 ? setStep(step + 1) : onDone()), COUNTDOWN_STEP_MS);
    return () => clearTimeout(timer);
  }, [step, onDone]);

  // On "Go!" the screen dips to black with the word held up; the game screen keeps it there until the
  // board is drawn, and only then does it burst away (see HeldGo).
  const going = step === STEPS.length - 1;

  return createPortal(
    <output
      aria-live="assertive"
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/75 backdrop-blur-sm',
        going && 'countdown-exit',
      )}
    >
      <p className="m-0 text-sm font-black uppercase tracking-[0.4em] text-metal-light">Battle starting</p>
      <span
        key={step}
        className={cn(
          going ? 'countdown-hold' : 'countdown-pop',
          'font-mono text-[9rem] leading-none font-black text-hazard drop-shadow-[0_0_30px_rgba(246,201,69,0.7)]',
        )}
      >
        {STEPS[step]}
      </span>
    </output>,
    document.body,
  );
}

/**
 * The countdown's last beat, carried over into the game: "Go!" stays up in the dark while the board gets
 * ready, then bursts outward as the game appears. Rendered exactly where the countdown left it.
 */
export function HeldGo({ releasing }: { releasing: boolean }) {
  return createPortal(
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black',
        releasing && 'go-release',
      )}
    >
      <p className="m-0 text-sm font-black uppercase tracking-[0.4em] text-metal-light">Battle starting</p>
      <span
        className={cn(
          releasing && 'countdown-go',
          'font-mono text-[9rem] leading-none font-black text-hazard drop-shadow-[0_0_30px_rgba(246,201,69,0.7)]',
        )}
      >
        Go!
      </span>
    </div>,
    document.body,
  );
}
