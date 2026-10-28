import type { ReactNode } from 'react';
import { cn } from '../../../../utils/cn';

interface GameHeadingProps {
  children: ReactNode;
  className?: string;
}

/** A small in-game section title with the lobby's hazard-yellow marker. */
export function GameHeading({ children, className }: GameHeadingProps) {
  return (
    <h2
      className={cn('m-0 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-text-light', className)}
    >
      <span className="h-3 w-1 shrink-0 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.6)]" aria-hidden="true" />
      {children}
    </h2>
  );
}
