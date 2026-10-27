import { useEffect, useState } from 'react';

const STEPS = ['3', '2', '1', 'Go!'];
export const COUNTDOWN_STEP_MS = 700;

/** A full-screen 3, 2, 1 shown to every pilot as the battle starts. */
export function StartCountdown({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => (step < STEPS.length - 1 ? setStep(step + 1) : onDone()), COUNTDOWN_STEP_MS);
    return () => clearTimeout(timer);
  }, [step, onDone]);

  return (
    <output
      aria-live="assertive"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/75 backdrop-blur-sm"
    >
      <p className="m-0 text-sm font-black uppercase tracking-[0.4em] text-metal-light">Battle starting</p>
      <span
        key={step}
        className="countdown-pop font-mono text-[9rem] leading-none font-black text-hazard drop-shadow-[0_0_30px_rgba(246,201,69,0.7)]"
      >
        {STEPS[step]}
      </span>
    </output>
  );
}
