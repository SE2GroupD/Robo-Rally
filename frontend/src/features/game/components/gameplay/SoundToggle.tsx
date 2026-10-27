import { useSoundSetting } from '../../hooks/useSound';
import { cn } from '../../../../utils/cn';

/** Turns the game's sounds on or off. They start off. */
export function SoundToggle() {
  const { soundOn, setSoundOn } = useSoundSetting();
  return (
    <button
      type="button"
      aria-label="Sound"
      aria-pressed={soundOn}
      title={soundOn ? 'Sound on' : 'Sound off'}
      onClick={() => setSoundOn(!soundOn)}
      className={cn(
        'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg ring-1 transition-[translate,background-color,color] duration-150 hover:-translate-y-0.5 motion-reduce:transition-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
        soundOn ? 'bg-hazard/15 text-hazard ring-hazard/50' : 'bg-white/[0.04] text-metal ring-white/10 hover:text-metal-light',
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
        {soundOn ? (
          <>
            <path d="M16 9a4 4 0 0 1 0 6" strokeLinecap="round" />
            <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" strokeLinecap="round" />
          </>
        ) : (
          <path d="M16 9l5 6M21 9l-5 6" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
