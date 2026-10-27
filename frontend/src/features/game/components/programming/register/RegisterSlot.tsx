import { type ReactElement, type ReactNode } from 'react';
import registerBackground from '../../../../../assets/register.png';
import { cn } from '../../../../../utils/cn';

interface RegisterSlotProps {
  className?: string;
  size?: 'default' | 'small' | 'fill';
  children?: ReactElement | null;
  /** Shown faintly inside the slot while it holds no card, such as the register number. */
  placeholder?: ReactNode;
}

export function RegisterSlot({ className = '', children, size = 'default', placeholder }: RegisterSlotProps) {
  return (
    <div
      className={cn(
        'pointer-events-auto grid aspect-2/3 place-items-center overflow-visible rounded-md bg-cover',
        size === 'fill' ? 'h-full w-full min-h-0 min-w-0' : size === 'small' ? 'h-[72px] w-[48px]' : 'h-[144px] w-[96px]',
        // An empty slot is a recessed socket, so it never looks like a face-down card.
        children
          ? 'bg-slate-800 shadow-lg'
          : 'border-2 border-dashed border-white/10 bg-slate-950/70 shadow-[inset_0_4px_12px_rgba(0,0,0,0.6)]',
        className,
      )}
      style={children ? { backgroundImage: `url(${registerBackground})` } : undefined}
    >
      {children ??
        (placeholder !== undefined && (
          <span aria-hidden="true" className="select-none text-3xl font-black text-white/10">
            {placeholder}
          </span>
        ))}
    </div>
  );
}
