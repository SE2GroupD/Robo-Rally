import registerBackground from '../../../../assets/register.png';

interface CardPilesProps {
  drawPileCount: number;
  discardPileCount: number;
}

const PILE_CLASSES =
  'flex min-w-0 items-center gap-3 rounded-lg bg-slate-950/60 px-2.5 py-2 ring-1 ring-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]';

export function CardPiles({ drawPileCount, discardPileCount }: CardPilesProps) {
  return (
    <div className="flex w-32 shrink-0 flex-col justify-center gap-2" aria-label="Card piles">
      <section aria-label="Draw pile" className={PILE_CLASSES}>
        {/* A small stack of card backs, thinner as the pile runs low. */}
        <span aria-hidden="true" className="relative h-12 w-8 shrink-0">
          {drawPileCount > 2 && (
            <span className="absolute inset-0 translate-x-1 -translate-y-1 rounded bg-slate-700 ring-1 ring-black/40" />
          )}
          {drawPileCount > 1 && (
            <span className="absolute inset-0 translate-x-0.5 -translate-y-0.5 rounded bg-slate-600 ring-1 ring-black/40" />
          )}
          <img src={registerBackground} alt="" className="relative h-12 w-8 rounded object-cover shadow-md" />
        </span>
        <PileCount title="Draw pile" count={drawPileCount} />
      </section>
      <section aria-label="Discard pile" className={PILE_CLASSES}>
        <span aria-hidden="true" className="h-12 w-8 shrink-0 rounded border border-dashed border-metal-dark" />
        <PileCount title="Discard pile" count={discardPileCount} />
      </section>
    </div>
  );
}

function PileCount({ title, count }: { title: string; count: number }) {
  return (
    <div className="text-[10px] text-text-muted">
      <h3 className="m-0 font-black uppercase tracking-wider text-metal-light">{title}</h3>
      <p className="m-0 text-xs font-bold tabular-nums text-text-light">
        {count} {count === 1 ? 'card' : 'cards'}
      </p>
    </div>
  );
}
