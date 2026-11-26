import type { ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { Background } from '../background/Background';

interface MenuScreenProps {
  children: ReactNode;
  className?: string;
  img: string;
  panelClassName?: string;
  subtitle?: string;
  title?: string;
  /** Something small pinned to the top-right corner of the screen, for example a profile button. */
  topRight?: ReactNode;
}

export function MenuScreen({ children, className = '', img, panelClassName = '', subtitle, title, topRight }: MenuScreenProps) {
  const screenClassNames = cn(
    'flex min-h-screen w-screen items-center justify-center px-4 py-8 text-text-light sm:p-8',
    className,
  );

  const panelClassNames = cn(
    'relative z-10 w-full max-w-lg rounded-lg border-2 border-panel-border/90',
    'bg-panel/90 p-5 text-text-light shadow-[0_18px_36px_rgba(0,0,0,0.7)] sm:p-8',
    'backdrop-blur-sm',
    panelClassName,
  );

  return (
    <Background className={screenClassNames} img={img}>
      {topRight ? <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">{topRight}</div> : null}
      <section className={panelClassNames}>
        {title ? (
          <>
            <h1 className="m-0 bg-linear-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-center text-4xl font-black uppercase tracking-[0.08em] text-transparent drop-shadow-[0_3px_0_rgba(0,0,0,0.55)] sm:text-5xl">
              {title}
            </h1>
            {/* A strip of hazard tape under the title. */}
            <div
              className="mx-auto mt-3 h-1.5 w-28 rounded-full bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_8px,var(--color-text-dark)_8px_16px)] opacity-90"
              aria-hidden="true"
            />
          </>
        ) : null}
        {subtitle ? (
          <p className="mx-auto mb-0 mt-4 flex w-fit items-center gap-2 rounded-full bg-hazard/10 px-4 py-1.5 text-xs font-black uppercase tracking-[0.25em] text-hazard ring-1 ring-hazard/40 sm:text-sm">
            <span className="h-2 w-2 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.9)]" aria-hidden="true" />
            {subtitle}
          </p>
        ) : null}
        <div className={cn('flex flex-col gap-5', (title || subtitle) && 'mt-6')}>{children}</div>
      </section>
    </Background>
  );
}
