import { useId } from 'react';
import { cn } from '../../../../../utils/cn';
import wormImage from '../../../../../assets/cards/worm.png';
import trojanHorseImage from '../../../../../assets/cards/trojanHorse.png';
import type { DeckOptions } from '../../../api/roomApi';
import { LobbyPanel } from '../lobby/LobbyPanel';

const SETTINGS = [
  {
    key: 'wormInStartingDecks',
    title: 'Worm card in starting decks',
    description: 'Reboots your robot the moment it activates, and the rest of your program is lost.',
    image: wormImage,
  },
  {
    key: 'trojanHorseInStartingDecks',
    title: 'Trojan Horse card in starting decks',
    description: 'Gives you 2 SPAM when it activates, then the top card of your deck is played instead.',
    image: trojanHorseImage,
  },
] as const;

interface GameSettingsProps {
  value: DeckOptions;
  /** Reports only the option that changed. Without it the panel is read-only, as it is for everyone but the host. */
  onChange?: (change: DeckOptions) => void;
  /** Locks the options while another change is being saved. */
  disabled?: boolean;
}

/** The lobby's game rules: which damage cards every player's starting deck also holds. Both start off. */
export function GameSettings({ value, onChange, disabled = false }: GameSettingsProps) {
  const readOnly = !onChange;
  return (
    <LobbyPanel
      title="Game settings"
      aria-label="Game settings"
      hint={
        readOnly
          ? 'The host chose which extra damage cards start in every deck.'
          : "Add a damage card to every player's starting deck. You can change this until the battle starts."
      }
    >
      <div className="grid gap-3">
        {SETTINGS.map(({ key, title, description, image }) => (
          <SettingTile
            key={key}
            title={title}
            description={description}
            image={image}
            checked={Boolean(value[key])}
            readOnly={readOnly}
            disabled={disabled}
            onChange={(checked) => onChange?.({ [key]: checked })}
          />
        ))}
      </div>
    </LobbyPanel>
  );
}

interface SettingTileProps {
  title: string;
  description: string;
  image: string;
  checked: boolean;
  readOnly: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}

/** One option: the card's art, what it does and an on/off switch. The real control is the checkbox inside the label. */
function SettingTile({ title, description, image, checked, readOnly, disabled, onChange }: SettingTileProps) {
  const id = useId();
  const interactive = !readOnly && !disabled;
  return (
    <label
      className={cn(
        'group relative flex items-center gap-4 rounded-lg p-3 ring-1 transition-[background-color,box-shadow,transform] duration-200',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-hazard',
        checked ? 'bg-hazard/10 ring-2 ring-hazard shadow-[0_0_20px_rgba(246,201,69,0.25)]' : 'bg-white/4 ring-white/10',
        interactive && 'cursor-pointer hover:-translate-y-0.5 motion-reduce:transform-none',
        interactive && !checked && 'hover:bg-white/8 hover:ring-white/25',
        readOnly && 'cursor-default',
        !readOnly && disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        disabled={readOnly || disabled}
        onChange={(event) => interactive && onChange(event.target.checked)}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
      />
      <span aria-hidden="true" className="flex h-20 w-14 shrink-0 items-center justify-center">
        <img
          src={image}
          alt=""
          className={cn(
            'h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)] transition-[transform,filter,opacity] duration-200',
            checked ? '-rotate-3 scale-105' : 'opacity-60 grayscale',
            interactive && 'group-hover:-rotate-3',
          )}
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        <span id={`${id}-title`} className={cn('font-bold leading-tight', checked ? 'text-hazard' : 'text-text-light')}>
          {title}
        </span>
        <span id={`${id}-description`} className="text-sm text-text-muted">
          {description}
        </span>
      </span>
      <span aria-hidden="true" className="flex shrink-0 flex-col items-center gap-1">
        <span
          className={cn('relative h-6 w-11 rounded-full transition-colors duration-200', checked ? 'bg-hazard' : 'bg-white/15')}
        >
          <span
            className={cn(
              'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-slate-950 shadow transition-transform duration-200 motion-reduce:transition-none',
              checked && 'translate-x-5',
            )}
          />
        </span>
        <span className={cn('text-[10px] font-black uppercase tracking-widest', checked ? 'text-hazard' : 'text-text-muted')}>
          {checked ? 'On' : 'Off'}
        </span>
      </span>
    </label>
  );
}
