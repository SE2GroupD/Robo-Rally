import type { ReactNode } from 'react';
import { cn } from '../../../../../utils/cn';

interface LobbyPanelProps {
  title?: string;
  hint?: ReactNode;
  /** Shown at the right of the title, such as the player count. */
  aside?: ReactNode;
  className?: string;
  'aria-label'?: string;
  children: ReactNode;
}

/** One lobby section: a soft panel with a game-style title instead of a hard border. */
export function LobbyPanel({ title, hint, aside, className, children, 'aria-label': label }: LobbyPanelProps) {
  return (
    <section
      aria-label={label}
      className={cn(
        'lobby-fade-in rounded-xl bg-slate-950/55 p-4 ring-1 ring-white/5 sm:p-5',
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_30px_rgba(0,0,0,0.35)]',
        className,
      )}
    >
      {title && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <LobbyHeading>{title}</LobbyHeading>
            {hint && <p className="mb-0 mt-1 text-sm text-text-muted">{hint}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** The lobby's section title: small caps with a hazard-yellow marker. */
export function LobbyHeading({ children, as: Tag = 'h2' }: { children: ReactNode; as?: 'h2' | 'h3' }) {
  return (
    <Tag className="m-0 flex items-center gap-2 text-sm font-black uppercase tracking-[0.18em] text-text-light">
      <span className="h-4 w-1 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.6)]" aria-hidden="true" />
      {children}
    </Tag>
  );
}
