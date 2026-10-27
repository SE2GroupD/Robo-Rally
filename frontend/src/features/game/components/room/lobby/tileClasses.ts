import { cn } from '../../../../../utils/cn';

/** A choice tile used across the lobby; the picked one glows hazard yellow. */
export function tileClasses(selected: boolean) {
  return cn(
    'cursor-pointer rounded-lg ring-1 transition-[background-color,box-shadow,color] duration-200',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
    'disabled:cursor-not-allowed disabled:opacity-35',
    selected
      ? 'bg-hazard/10 text-hazard ring-2 ring-hazard shadow-[0_0_20px_rgba(246,201,69,0.25)]'
      : 'bg-white/[0.04] text-metal-light ring-white/10 enabled:hover:bg-white/[0.08] enabled:hover:ring-white/25',
  );
}
