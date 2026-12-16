import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GamePausePanel } from '../../features/game/components/gameplay/GamePausePanel';
import type { PauseStateDto } from '../../features/game/types/GameStateDto';

const players = [
  { playerId: 'p1', playerName: 'Alice', avatarId: 1 },
  { playerId: 'p2', playerName: 'Bob', avatarId: 2 },
  { playerId: 'p3', playerName: 'Carol', avatarId: 3 },
];

function formatLocalDateTime(date: Date): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function baseProps() {
  return {
    players,
    disconnectedPlayerIds: [] as string[],
    currentPlayerId: 'p1',
    isHost: true,
    requestingPause: false,
    isGamePaused: false,
    onRequestPause: vi.fn(),
    onCancelRequest: vi.fn(),
    onVote: vi.fn(),
    onResumeReady: vi.fn(),
    onProlong: vi.fn(),
    onResumeEarly: vi.fn(),
    onLeaveToMenu: vi.fn(),
  };
}

describe('GamePausePanel', () => {
  it('submits a custom future date and time from the schedule dialog, rejects past values, and supports canceling', async () => {
    const user = userEvent.setup();
    const props = baseProps();
    render(<GamePausePanel {...props} requestingPause={true} />);

    const dialog = screen.getByRole('dialog', { name: 'Schedule Pause' });
    const dateTimeInput = within(dialog).getByLabelText('Resume date and time');

    // Past date/time is rejected inline.
    const past = new Date(Date.now() - 60 * 60_000);
    fireEvent.change(dateTimeInput, { target: { value: formatLocalDateTime(past) } });
    await user.click(within(dialog).getByRole('button', { name: 'Start Pause Vote' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Choose a future date and time.');
    expect(props.onRequestPause).not.toHaveBeenCalled();

    // Future date (tomorrow at 14:30) is submitted cleanly.
    const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
    tomorrow.setHours(14, 30, 0, 0);
    fireEvent.change(dateTimeInput, { target: { value: formatLocalDateTime(tomorrow) } });
    await user.click(within(dialog).getByRole('button', { name: 'Start Pause Vote' }));

    expect(props.onRequestPause).toHaveBeenCalledTimes(1);
    const chosenMs = props.onRequestPause.mock.calls[0][0] as number;
    expect(chosenMs).toBe(tomorrow.getTime());

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(props.onCancelRequest).toHaveBeenCalledTimes(1);
  });

  it('supports voting No, shows already-voted state, and excludes disconnected players from vote totals', async () => {
    const user = userEvent.setup();
    const props = baseProps();
    const openPause: PauseStateDto = {
      round: 1,
      requestedByPlayerId: 'p2',
      status: 'OPEN',
      votes: { p2: true, p3: false },
      voteEndsAtEpochMs: Date.now() + 12_000,
      requestedResumeAtEpochMs: Date.now() + 5 * 60_000,
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: false,
    };

    const { rerender } = render(<GamePausePanel {...props} pauseState={openPause} disconnectedPlayerIds={['p3']} />);

    expect(screen.getByText(/Yes: 1 · No: 0 \(need more than half of 2\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Vote No' }));
    expect(props.onVote).toHaveBeenCalledWith(false);

    rerender(
      <GamePausePanel {...props} pauseState={{ ...openPause, votes: { p2: true, p1: false } }} disconnectedPlayerIds={['p3']} />,
    );
    expect(screen.getByText('You voted No')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vote Yes' })).not.toBeInTheDocument();
  });

  it('disables Resume Early with fewer than 2 players, supports custom prolong date-time, and lets players return to menu without stopping', async () => {
    const user = userEvent.setup();
    const props = baseProps();
    const pauseEndsAt = Date.now() + 5 * 60_000;
    const pausedState: PauseStateDto = {
      round: 1,
      requestedByPlayerId: 'p1',
      status: 'PASSED',
      votes: { p1: true, p2: true },
      requestedResumeAtEpochMs: pauseEndsAt,
      pauseEndsAtEpochMs: pauseEndsAt,
      resumeReadyPlayerIds: ['p1'],
      pausedInCurrentRound: true,
    };

    const { rerender } = render(
      <GamePausePanel {...props} pauseState={pausedState} isGamePaused={true} disconnectedPlayerIds={['p2', 'p3']} />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Game Paused' });
    expect(within(dialog).getByRole('button', { name: 'Ready — waiting for players…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Resume Early' })).toBeDisabled();
    expect(within(dialog).getByText('At least 2 players must rejoin or be ready to resume early.')).toBeInTheDocument();

    // Players can step back to the menu while paused and rejoin later.
    await user.click(within(dialog).getByRole('button', { name: 'Back to Menu (Rejoin Later)' }));
    expect(props.onLeaveToMenu).toHaveBeenCalledTimes(1);

    // Earlier prolong time is rejected inline.
    const prolongInput = within(dialog).getByLabelText('New resume date and time');
    fireEvent.change(prolongInput, { target: { value: formatLocalDateTime(new Date(pauseEndsAt - 60_000)) } });
    await user.click(within(dialog).getByRole('button', { name: 'Prolong' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Choose a date and time later than the current resume time.');
    expect(props.onProlong).not.toHaveBeenCalled();

    // Future date/time after pauseEndsAt succeeds.
    const laterDate = new Date(pauseEndsAt + 25 * 60 * 60_000);
    laterDate.setSeconds(0, 0);
    fireEvent.change(prolongInput, { target: { value: formatLocalDateTime(laterDate) } });
    await user.click(within(dialog).getByRole('button', { name: 'Prolong' }));
    expect(props.onProlong).toHaveBeenCalledWith(laterDate.getTime());

    // When p2 reconnects (only p3 is disconnected), Resume Early is enabled and warns 1 absent player will be kicked.
    rerender(<GamePausePanel {...props} pauseState={pausedState} isGamePaused={true} disconnectedPlayerIds={['p3']} />);
    const resumeEarlyBtn = within(dialog).getByRole('button', { name: 'Resume Early' });
    expect(resumeEarlyBtn).toBeEnabled();
    expect(within(dialog).getByText('1 absent player(s) will be kicked.')).toBeInTheDocument();

    await user.click(resumeEarlyBtn);
    expect(props.onResumeEarly).toHaveBeenCalledTimes(1);
  });

  it('allows solo host to resume early with 1 player and formats multi-day countdowns', () => {
    const props = baseProps();
    const pausedState: PauseStateDto = {
      round: 1,
      requestedByPlayerId: 'p1',
      status: 'PASSED',
      votes: { p1: true },
      pauseEndsAtEpochMs: Date.now() + 26 * 60 * 60_000,
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: true,
    };

    render(<GamePausePanel {...props} players={[players[0]]} pauseState={pausedState} isGamePaused={true} />);

    const dialog = screen.getByRole('dialog', { name: 'Game Paused' });
    expect(within(dialog).getByRole('status', { name: 'Pause countdown' }).textContent).toMatch(/^1d 0[12]:/);
    expect(within(dialog).getByRole('button', { name: 'Resume Early' })).toBeEnabled();
    expect(within(dialog).getByText('All present players will resume now.')).toBeInTheDocument();
  });

  it('informs players when paused during a mid-turn special card choice that the choice timer is frozen', () => {
    const props = baseProps();
    const pausedState: PauseStateDto = {
      round: 2,
      requestedByPlayerId: 'p1',
      status: 'PASSED',
      votes: { p1: true, p2: true },
      pauseEndsAtEpochMs: Date.now() + 5 * 60_000,
      resumeReadyPlayerIds: [],
      pausedInCurrentRound: true,
    };

    render(
      <GamePausePanel
        {...props}
        pauseState={pausedState}
        isGamePaused={true}
        pendingChoices={[
          {
            playerId: 'p2',
            registerNumber: 3,
            card: 'WEASEL_ROUTINE',
            options: ['TURN_LEFT', 'TURN_RIGHT', 'U_TURN'],
          },
        ]}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Game Paused' });
    expect(
      within(dialog).getByText(
        /Paused during Bob's Weasel Routine choice \(Register 3\) — choice timer is frozen until resume\./,
      ),
    ).toBeInTheDocument();
  });
});
