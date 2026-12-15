import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SavedMatchReplayPage } from '../../features/game/pages/SavedMatchReplayPage';
import type { MatchReplayData } from '../../features/game/types/MatchHistory';
import { defaultMapLayout } from '../fixtures/mapLayouts';

vi.mock('../../features/game/components/map/Map', () => ({ Map: () => null }));

const robot = { playerId: 'a', x: 1, y: 1, direction: 'NORTH' } as const;
const archive: MatchReplayData = {
  matchId: 'saved',
  viewerPlayerId: 'a',
  mapId: defaultMapLayout.mapId,
  mapName: defaultMapLayout.name,
  layout: defaultMapLayout,
  width: 12,
  height: 12,
  totalCheckpoints: 3,
  players: ['Alice', 'Bob'].map((playerName, i) => ({
    playerName,
    playerId: i ? 'b' : 'a',
    avatarId: i + 1,
    robotName: null,
    rank: i + 1,
    completedCheckpoints: 0,
    won: false,
  })),
  rounds: [
    {
      round: 1,
      startingRobots: [robot, { ...robot, playerId: 'b', x: 2 }],
      revealedRegisters: [{ a: 'SPAM', b: 'TURN_RIGHT' }, { b: 'AGAIN' }],
      steps: [
        {
          registerNumber: 1,
          phases: [{ phase: 'CARD', robots: [{ ...robot, card: 'SPAM', replacement: 'POWER_UP' }] }],
        },
        { registerNumber: 2, phases: [{ phase: 'GEAR', robots: [{ ...robot, card: null }] }] },
      ],
    },
  ],
};

async function openReplay(data: MatchReplayData) {
  const onBack = vi.fn();
  render(<SavedMatchReplayPage matchId="saved" onBack={onBack} loadReplay={async () => data} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Pause replay' }));
  return onBack;
}

it('shows archived cards by player under standings and restores them on backward navigation', async () => {
  const onBack = await openReplay(archive);
  const standings = within(screen.getByLabelText('Replay standings'));
  const next = screen.getByRole('button', { name: 'Next replay step' });
  expect(standings.queryByRole('region', { name: 'Revealed registers' })).toBeNull();
  fireEvent.click(next);
  const panel = within(standings.getByRole('region', { name: 'Revealed registers' }));
  expect(panel.getAllByRole('heading', { level: 4 }).map((node) => node.textContent)).toEqual(['Alice', 'Bob']);
  const [alice, bob] = panel.getAllByRole('list');
  expect(within(alice).getByRole('button', { name: 'SPAM' })).toBeDisabled();
  expect(within(alice).getByRole('button', { name: 'Replaced by Power Up' })).toBeDisabled();
  expect(within(bob).getByRole('button', { name: 'Turn Right' })).toBeDisabled();
  expect(panel.queryByText('R2')).toBeNull();
  fireEvent.click(next);
  expect(panel.getAllByText('R2')).toHaveLength(2);
  expect(within(alice).getByLabelText('No card')).toBeVisible();
  expect(within(bob).getByRole('button', { name: 'Again' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Previous replay step' }));
  expect(panel.queryByText('R2')).toBeNull();
  expect(panel.getByTitle('Replaced by Power Up')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Exit replay' }));
  expect(onBack).toHaveBeenCalledOnce();
});

it('keeps an older archive navigable without displaying cards from phase events', async () => {
  await openReplay({ ...archive, rounds: [{ ...archive.rounds[0], revealedRegisters: undefined }] });
  fireEvent.click(screen.getByRole('button', { name: 'Next replay step' }));
  expect(screen.getByRole('button', { name: 'Previous replay step' })).toBeEnabled();
  expect(screen.queryByRole('region', { name: 'Revealed registers' })).toBeNull();
});
