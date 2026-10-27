import { useState, type ReactNode } from 'react';
import { LobbyHeading, LobbyPanel } from '../lobby/LobbyPanel';
import { CopyIcon } from '../lobby/LobbyIcons';

interface RoomCodeProps {
  roomCode: string;
  /** Shown beside the code in the same panel (the host's visibility choice). */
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
    <LobbyPanel>
      <div className="flex flex-col gap-6 md:flex-row md:gap-8">
        {children}
        <div className="flex flex-1 flex-col">
          <LobbyHeading>Room code</LobbyHeading>
          <div className="mt-4 flex items-stretch gap-2">
            <span className="flex flex-1 select-text items-center justify-center rounded-lg bg-black/45 px-4 py-2 font-mono text-3xl font-black tracking-[0.35em] text-hazard shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)] drop-shadow-[0_0_8px_rgba(246,201,69,0.35)]">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={copyCode}
              aria-label="Copy Code"
              title="Copy the room code"
              className="flex cursor-pointer items-center gap-2 rounded-lg bg-white/[0.06] px-4 text-sm font-bold text-metal-light ring-1 ring-white/10 transition-colors hover:bg-white/[0.12] hover:text-text-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard"
            >
              <CopyIcon />
              Copy
            </button>
          </div>
          <p className="mb-0 mt-3 text-sm text-text-muted">
            {copyMessage ? <output>{copyMessage}</output> : 'Share it with friends so they can join.'}
          </p>
        </div>
      </div>
    </LobbyPanel>
  );
}
