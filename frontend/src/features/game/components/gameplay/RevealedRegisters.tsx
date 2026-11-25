import type { CardType } from '../../types/CardType';
import { CARD_LABELS } from '../../data/cardLabels';
import { ProgrammingCard } from '../programming/ProgrammingCard';

interface Props {
  registers: Record<string, CardType>[];
  replacements: Record<string, CardType>[];
  players: { playerId: string; playerName: string }[];
}

export function RevealedRegisters({ registers, replacements, players }: Props) {
  return (
    <section aria-label="Revealed registers" className="mt-3 max-h-[55%] shrink-0 overflow-auto border-t border-white/10 pt-2">
      <h3 className="mb-2 text-sm font-bold text-white">Revealed registers</h3>
      {players.map(({ playerId, playerName }) => (
        <div key={playerId} className="mb-2">
          <h4 className="text-xs font-bold text-metal">{playerName}</h4>
          <ol className="grid grid-cols-3 gap-1 xl:grid-cols-5">
            {registers.map((cards, index) => {
              const card = cards[playerId];
              const replacement = replacements[index]?.[playerId];
              return (
                <li key={index} className="rounded bg-slate-900 text-center text-xs">
                  <span>R{index + 1}</span>
                  {card ? (
                    <div className="h-14" title={CARD_LABELS[card]}>
                      <ProgrammingCard type={card} disabled />
                    </div>
                  ) : (
                    <span aria-label="No card"> —</span>
                  )}
                  {replacement && (
                    <div title={`Replaced by ${CARD_LABELS[replacement]}`}>
                      <span aria-hidden="true" className="text-hazard">
                        ↓
                      </span>
                      <div className="h-14">
                        <ProgrammingCard type={replacement} actionLabel={`Replaced by ${CARD_LABELS[replacement]}`} disabled />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
