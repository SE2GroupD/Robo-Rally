import type { ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { Background } from '../background/Background';
import { BrandLogo } from './BrandLogo';

interface MenuScreenProps {
  children: ReactNode;
  className?: string;
  img: string;
  panelClassName?: string;
  subtitle?: string;
  title?: string;
  variant?: 'default' | 'task';
  /** Something small pinned to the top-right corner of the screen, for example a profile button. */
  topRight?: ReactNode;
  /** Optional decorative scene behind the menu controls. */
  backgroundScene?: ReactNode;
  showLogo?: boolean;
}

export function MenuScreen({
  children,
  className = '',
  img,
  panelClassName = '',
  subtitle,
  title,
  variant = 'default',
  topRight,
  backgroundScene,
  showLogo = false,
}: MenuScreenProps) {
  const isTaskScreen = variant === 'task';
  const screenClassNames = cn(
    'flex min-h-screen w-screen items-center justify-center px-4 py-8 text-text-light sm:p-8',
    className,
  );

  const panelClassNames = cn(
    'relative z-10 w-full max-w-lg rounded-lg p-5 text-text-light sm:p-8',
    isTaskScreen
      ? 'border border-[#343a40] bg-[#1f242a] shadow-[0_4px_12px_rgba(0,0,0,0.25)]'
      : 'border-2 border-panel-border/90 bg-panel/90 shadow-[0_18px_36px_rgba(0,0,0,0.7)] backdrop-blur-sm',
    panelClassName,
  );

  return (
    <Background className={screenClassNames} img={img}>
      {backgroundScene}
      {showLogo && <BrandLogo className="absolute left-4 top-3 z-10 w-44 lg:left-[7vw] lg:w-56" />}
      {topRight ? <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">{topRight}</div> : null}
      <section className={panelClassNames}>
        {title ? (
          <>
            <h1
              className={cn(
                'm-0 text-center font-black uppercase text-text-light',
                isTaskScreen
                  ? 'text-2xl tracking-[0.04em] sm:text-3xl'
                  : 'bg-linear-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-4xl tracking-[0.08em] text-transparent drop-shadow-[0_3px_0_rgba(0,0,0,0.55)] sm:text-5xl',
              )}
            >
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
          <p
            className={cn(
              'mx-auto mb-0 flex w-fit items-center gap-2 text-hazard',
              isTaskScreen
                ? 'mt-3 text-sm font-bold'
                : 'mt-4 rounded-full bg-hazard/10 px-4 py-1.5 text-xs font-black uppercase tracking-[0.25em] ring-1 ring-hazard/40 sm:text-sm',
            )}
          >
            <span className="h-2 w-2 rounded-full bg-hazard" aria-hidden="true" />
            {subtitle}
          </p>
        ) : null}
        <div className={cn('flex flex-col gap-5', (title || subtitle) && 'mt-6')}>{children}</div>
      </section>
    </Background>
  );
}
