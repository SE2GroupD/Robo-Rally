import { Button } from '../../../../../foundation/components/button/Button';
import type { KickReason } from '../../../api/roomApi';
import { kickReasonMessage } from '../../../data/kickReasons';

/** What a kicked player sees in place of the lobby. */
export function KickedNotice({ reason, onLeft }: { reason: KickReason | null; onLeft: () => void }) {
  return (
    <section
      aria-labelledby="kicked-title"
      className="lobby-fade-in mx-auto w-full max-w-xl overflow-clip rounded-2xl bg-slate-950/70 text-center ring-1 ring-robot-orange/35 shadow-[0_0_60px_rgba(231,111,40,0.15),0_20px_50px_rgba(0,0,0,0.6)]"
    >
      <div
        aria-hidden="true"
        className="game-tape-march h-1.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,var(--color-text-dark)_10px_20px)] opacity-80"
      />
      <div className="flex flex-col items-center gap-5 px-6 py-9">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-robot-orange/15 text-robot-orange ring-2 ring-robot-orange/60 shadow-[0_0_24px_rgba(231,111,40,0.45)]"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" className="h-7 w-7">
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
            <path d="M10 17l-5-5 5-5" />
            <path d="M5 12h11" />
          </svg>
        </div>
        <div>
          <h2 id="kicked-title" className="m-0 text-3xl font-black uppercase tracking-wide">
            Removed from the room
          </h2>
          <p className="mb-0 mt-2 text-text-muted">The host kicked you out of this battle.</p>
        </div>
        <p className="m-0 inline-flex items-center gap-2 rounded-full bg-hazard/10 px-4 py-1.5 text-sm font-semibold text-hazard ring-1 ring-hazard/40">
          <span className="h-2 w-2 rounded-full bg-hazard shadow-[0_0_8px_rgba(246,201,69,0.9)]" aria-hidden="true" />
          {kickReasonMessage(reason)}
        </p>
        <Button className="w-full max-w-sm" onClick={onLeft} size="large">
          Back to Menu
        </Button>
      </div>
    </section>
  );
}
