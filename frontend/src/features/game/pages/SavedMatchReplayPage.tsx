import { useEffect, useState, type CSSProperties } from 'react';
import { Button } from '../../../foundation/components/button/Button';
import battleRoomImage from '../../../assets/hero.png';
import { fetchMatchReplay } from '../api/historyApi';
import { playerAvatar } from '../data/avatars';
import { useMatchReplay } from '../hooks/useMatchReplay';
import type { MatchReplayData } from '../types/MatchHistory';
import { Map } from '../components/map/Map';
import { RaceProgress } from '../components/gameplay/race-progress/RaceProgress';
import { GameHeading } from '../components/gameplay/GameHeading';
import { MatchReplayControls } from '../components/gameplay/match-replay/MatchReplayControls';
import { RevealedRegisters } from '../components/gameplay/RevealedRegisters';

const EMPTY_ROUNDS = [] as const;

interface SavedMatchReplayPageProps {
  matchId: string;
  onBack: () => void;
  loadReplay?: typeof fetchMatchReplay;
}

export function SavedMatchReplayPage({ matchId, onBack, loadReplay = fetchMatchReplay }: SavedMatchReplayPageProps) {
  const [result, setResult] = useState<{ matchId: string; data: MatchReplayData | null; error: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadReplay(matchId, controller.signal)
      .then((data) => setResult({ matchId, data, error: '' }))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            matchId,
            data: null,
            error: reason instanceof Error ? reason.message : 'Failed to load this replay.',
          });
      });
    return () => controller.abort();
  }, [loadReplay, matchId]);

  if (!result || result.matchId !== matchId)
    return <ReplayMessage title="Loading replay…" message="Preparing the board and recorded rounds." />;
  if (result.error) return <ReplayMessage title="Replay unavailable" message={result.error} onBack={onBack} />;
  const data = result.data;
  if (!data) return <ReplayMessage title="Replay unavailable" message="Replay data is missing." onBack={onBack} />;
  if (!data.rounds.length)
    return <ReplayMessage title="Replay unavailable" message="No recorded rounds were found for this match." onBack={onBack} />;

  return <ReplayViewer data={data} onBack={onBack} />;
}

function ReplayMessage({ title, message, onBack }: { title: string; message: string; onBack?: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-factory-bg p-6 text-center text-text-light">
      <section className="max-w-md rounded-xl bg-panel p-7 shadow-[0_22px_60px_rgba(0,0,0,0.55)]">
        <h1 className="m-0 text-2xl font-black">{title}</h1>
        <p className="mx-auto mb-0 mt-3 max-w-[48ch] text-sm text-text-muted">{message}</p>
        {onBack && (
          <Button className="mt-6" onClick={onBack} variant="secondary">
            Back to Match History
          </Button>
        )}
      </section>
    </main>
  );
}

function ReplayViewer({ data, onBack }: { data: MatchReplayData; onBack: () => void }) {
  const replay = useMatchReplay(data.rounds ?? EMPTY_ROUNDS, true);

  const frame = replay.frame;
  if (!frame) return <ReplayMessage title="Replay unavailable" message="No replay frames could be created." onBack={onBack} />;

  const players = data.players.map(({ playerId, playerName, avatarId, robotName }) => ({
    playerId,
    playerName,
    avatarId,
    robotName,
  }));
  const celebrating = new Set(frame.checkpointEvents.map((event) => event.playerId));
  const robots = frame.robots.map((robot) => {
    const playerIndex = Math.max(
      0,
      players.findIndex((player) => player.playerId === robot.playerId),
    );
    return {
      ...robot,
      avatarId: playerAvatar(robot.playerId, players) ?? 1,
      hue: playerIndex * 60,
      playedCard: frame.cards[robot.playerId],
      replacementCard: frame.replacements[robot.playerId],
      damageTaken: frame.damage[robot.playerId],
      rebooted: frame.rebooted.includes(robot.playerId),
      celebrating: celebrating.has(robot.playerId),
    };
  });

  return (
    <main className="game-enter relative isolate flex h-dvh flex-col overflow-clip bg-factory-bg text-white">
      <div
        aria-hidden="true"
        className="game-backdrop pointer-events-none absolute inset-0 -z-10"
        style={{ '--game-backdrop-image': `url(${battleRoomImage})` } as CSSProperties}
      />
      <header className="relative z-10 flex min-h-[64px] shrink-0 items-center gap-4 bg-slate-950/95 px-4 shadow-[0_10px_30px_rgba(0,0,0,0.55)] sm:px-6">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 truncate text-lg font-black uppercase tracking-[0.08em] text-text-light sm:text-2xl">
            Match <span className="text-hazard">Replay</span>
          </h1>
          <p className="m-0 mt-1 truncate text-xs font-medium text-text-muted" title={data.mapName}>
            {data.mapName} · {data.players.length} pilots
          </p>
        </div>
        <Button className="shrink-0" onClick={onBack} size="small" variant="secondary">
          Back to History
        </Button>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-hazard/70" />
      </header>

      <div className="grid min-h-0 min-w-0 flex-1 md:grid-cols-[184px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)]">
        <aside
          aria-label="Replay standings"
          className="hidden min-h-0 flex-col overflow-clip bg-slate-950/85 p-4 shadow-[12px_0_30px_rgba(0,0,0,0.28)] md:flex"
        >
          <GameHeading className="mb-3">
            Pilots <span className="font-bold tabular-nums text-metal">· {players.length}</span>
          </GameHeading>
          <RaceProgress
            players={players}
            progress={frame.checkpointProgress}
            totalCheckpoints={data.totalCheckpoints}
            currentPlayerId={data.viewerPlayerId}
            lockedInPlayerIds={[]}
            readinessState={{}}
          />
          {frame.revealedRegisters.length > 0 && (
            <RevealedRegisters registers={frame.revealedRegisters} replacements={frame.registerReplacements} players={players} />
          )}
        </aside>
        <section aria-label="Recorded match board" className="relative min-h-0 min-w-0 overflow-clip">
          <Map
            layout={data.layout}
            width={data.width}
            height={data.height}
            tiles={[]}
            robots={robots}
            currentPlayerId={data.viewerPlayerId}
            phase={frame.phase ?? undefined}
            laserBeams={frame.beams}
            beamKey={`${frame.round}-${frame.registerNumber}-${replay.frameIndex}`}
            revealed
          />
        </section>
      </div>

      <MatchReplayControls
        frame={frame}
        frameIndex={replay.frameIndex}
        frameCount={replay.frameCount}
        playing={replay.playing}
        speed={replay.speed}
        players={players}
        onTogglePlaying={replay.togglePlaying}
        onPrevious={replay.previous}
        onNext={replay.next}
        onSeek={replay.seek}
        onSpeedChange={replay.setSpeed}
        onExit={onBack}
      />
    </main>
  );
}
