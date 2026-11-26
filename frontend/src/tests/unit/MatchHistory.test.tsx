import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as historyApi from '../../features/game/api/historyApi';
import { MatchHistoryPage } from '../../features/game/pages/MatchHistoryPage';
import type { MatchHistoryItem } from '../../features/game/types/MatchHistory';

vi.mock('../../features/game/api/historyApi', () => ({
  fetchMatchHistory: vi.fn(),
}));

const mockMatches: MatchHistoryItem[] = [
  {
    matchId: 'm1',
    roomCode: 'AAA111',
    mapId: 'risky-crossing',
    mapName: 'Risky Crossing',
    training: false,
    playedAt: '2026-11-07T12:00:00Z',
    rounds: 5,
    totalCheckpoints: 3,
    status: 'COMPLETED',
    winnerPlayerId: 'me',
    winnerPlayerName: 'AcePilot',
    replayAvailable: true,
    myResult: {
      playerId: 'me',
      playerName: 'AcePilot',
      avatarId: 1,
      robotName: 'Twonky',
      rank: 1,
      completedCheckpoints: 3,
      won: true,
    },
    standings: [
      {
        playerId: 'me',
        playerName: 'AcePilot',
        avatarId: 1,
        robotName: 'Twonky',
        rank: 1,
        completedCheckpoints: 3,
        won: true,
      },
    ],
  },
  {
    matchId: 'm2',
    roomCode: 'SOLO01',
    mapId: 'burnout',
    mapName: 'Burnout',
    training: true,
    playedAt: '2026-11-06T10:00:00Z',
    rounds: 3,
    totalCheckpoints: 2,
    status: 'COMPLETED',
    winnerPlayerId: 'me',
    winnerPlayerName: 'AcePilot',
    replayAvailable: false,
    myResult: {
      playerId: 'me',
      playerName: 'AcePilot',
      avatarId: 1,
      robotName: 'Twonky',
      rank: 1,
      completedCheckpoints: 2,
      won: true,
    },
    standings: [
      {
        playerId: 'me',
        playerName: 'AcePilot',
        avatarId: 1,
        robotName: 'Twonky',
        rank: 1,
        completedCheckpoints: 2,
        won: true,
      },
    ],
  },
];

describe('MatchHistoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders pilot statistics and match cards when data is loaded', async () => {
    vi.mocked(historyApi.fetchMatchHistory).mockResolvedValue(mockMatches);

    render(<MatchHistoryPage username="AcePilot" onBack={vi.fn()} onWatchReplay={vi.fn()} />);

    expect(screen.getByText('Loading pilot match logs…')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Risky Crossing')).toBeInTheDocument();
      expect(screen.getByText('Burnout')).toBeInTheDocument();
    });

    // Check career stats
    expect(screen.getByText('Matches Played')).toBeInTheDocument();
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('100%')).toBeInTheDocument(); // win rate
  });

  it('filters matches between battles and training runs', async () => {
    const user = userEvent.setup();
    vi.mocked(historyApi.fetchMatchHistory).mockResolvedValue(mockMatches);

    render(<MatchHistoryPage username="AcePilot" onBack={vi.fn()} onWatchReplay={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Risky Crossing')).toBeInTheDocument();
    });

    // Filter to Battles only
    await user.click(screen.getByRole('tab', { name: /battles/i }));
    expect(screen.getByText('Risky Crossing')).toBeInTheDocument();
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();

    // Filter to Training Runs only
    await user.click(screen.getByRole('tab', { name: /training runs/i }));
    expect(screen.queryByText('Risky Crossing')).not.toBeInTheDocument();
    expect(screen.getByText('Burnout')).toBeInTheDocument();
  });

  it('displays empty state when pilot has no history', async () => {
    vi.mocked(historyApi.fetchMatchHistory).mockResolvedValue([]);

    render(<MatchHistoryPage username="AcePilot" onBack={vi.fn()} onWatchReplay={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('No matches recorded in this category yet.')).toBeInTheDocument();
    });
  });

  it('toggles standings details when button is clicked', async () => {
    const user = userEvent.setup();
    vi.mocked(historyApi.fetchMatchHistory).mockResolvedValue([mockMatches[0]]);

    render(<MatchHistoryPage username="AcePilot" onBack={vi.fn()} onWatchReplay={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Risky Crossing')).toBeInTheDocument();
    });

    expect(screen.queryByText('Final Race Standings')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /view standings/i }));

    expect(screen.getByText('Final Race Standings')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hide details/i })).toBeInTheDocument();
  });

  it('lists every deleted player in a match, even when they share the same id', async () => {
    const user = userEvent.setup();
    const deleted = {
      playerId: 'deleted-user',
      playerName: 'Deleted user',
      avatarId: null,
      robotName: null,
      completedCheckpoints: 0,
      won: false,
    };
    const match: MatchHistoryItem = {
      ...mockMatches[0],
      standings: [mockMatches[0].standings[0], { ...deleted, rank: 2 }, { ...deleted, rank: 3 }],
    };
    vi.mocked(historyApi.fetchMatchHistory).mockResolvedValue([match]);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<MatchHistoryPage username="AcePilot" onBack={vi.fn()} onWatchReplay={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: /view standings/i }));

    expect(within(screen.getByRole('table')).getAllByText('Deleted user')).toHaveLength(2);
    // React warns about duplicate keys on console.error; the key fix means it never does.
    expect(consoleError.mock.calls.flat().join(' ')).not.toContain('same key');
    consoleError.mockRestore();
  });  
  it('opens a saved replay and disables the action for older matches', async () => {
    const user = userEvent.setup();
    const onWatchReplay = vi.fn();
    vi.mocked(historyApi.fetchMatchHistory).mockResolvedValue(mockMatches);

    render(<MatchHistoryPage username="AcePilot" onBack={vi.fn()} onWatchReplay={onWatchReplay} />);

    await user.click(await screen.findByRole('button', { name: 'Watch Replay' }));
    expect(onWatchReplay).toHaveBeenCalledWith('m1');
    expect(screen.getByRole('button', { name: 'Replay Unavailable' })).toBeDisabled();
  });
});
