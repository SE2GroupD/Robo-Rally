import { useState, type ReactNode } from 'react';
import { Button } from '../../../../../foundation/components/button/Button';

interface RoomCodeProps {
  roomCode: string;
  /** Shown beside the code in the same box (the host's visibility choice). */
  children?: ReactNode;
}

export function RoomCode({ roomCode, children }: RoomCodeProps) {
  const [copyMessage, setCopyMessage] = useState('');
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopyMessage('Room code copied.');
    } catch {
      setCopyMessage('Could not copy. Select and copy the code manually.');
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded border border-metal-light p-4 md:flex-row">
      {children}
      <div className="flex flex-1 flex-col rounded-lg border-2 border-metal-dark bg-linear-to-b from-slate-700/60 to-slate-900/80 p-4 shadow-[inset_0_2px_0_rgba(255,255,255,0.08)]">
        <h2 className="m-0 text-[11px] font-bold uppercase tracking-[0.2em] text-metal">Room code</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="select-text rounded border border-dashed border-hazard/50 bg-black/40 px-4 py-2 font-mono text-3xl font-black tracking-[0.3em] text-hazard drop-shadow-[0_0_6px_rgba(246,201,69,0.45)]">
            {roomCode}
          </span>
          <Button onClick={copyCode} size="small" variant="secondary">
            Copy Code
          </Button>
        </div>
        <p className="mb-0 mt-3 text-sm text-text-muted">Share it with friends so they can join.</p>
        <output className="min-h-5 text-xs text-text-muted">{copyMessage}</output>
      </div>
    </section>
  );
}
