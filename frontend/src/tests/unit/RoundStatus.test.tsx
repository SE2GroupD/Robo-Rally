import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { RoundStatus } from '../../features/game/components/gameplay/RoundStatus';
import type { BoardStateDto, PendingChoiceDto } from '../../features/game/types/GameStateDto';

const players = [
  { playerId: 'me', playerName: 'Me', avatarId: null },
  { playerId: 'you', playerName: 'You', avatarId: null },
];

const state: BoardStateDto = {
  winner: null,
  gameId: 'g',
  width: 12,
  height: 12,
  robots: [],
  tiles: [],
  round: 2,
  lockedInPlayerIds: ['me', 'you'],
  checkpointProgress: [],
  totalCheckpoints: 4,
  lastResolution: null,
  pendingChoices: [],
};

const reboot = (playerId: string): PendingChoiceDto => ({
  playerId,
  registerNumber: 1,
  card: null,
  options: [],
  kind: 'REBOOT_DIRECTION',
  directions: ['NORTH', 'EAST', 'SOUTH', 'WEST'],
});

it('names the board laser phase while it is replayed', () => {
  render(
    <RoundStatus
      state={state}
      players={players}
      currentPlayerId="me"
      isReplaying
      playback={{ registerNumber: 2, phase: 'BOARD_LASER', cards: {} }}
    />,
  );
  expect(screen.getByText('Register 2 · Board lasers')).toBeInTheDocument();
});

it('names the robot laser phase while it is replayed', () => {
  render(
    <RoundStatus
      state={state}
      players={players}
      currentPlayerId="me"
      isReplaying
      playback={{ registerNumber: 3, phase: 'ROBOT_LASER', cards: {} }}
    />,
  );
  expect(screen.getByText('Register 3 · Robot lasers')).toBeInTheDocument();
});

it('tells the rebooted player to pick a facing', () => {
  render(
    <RoundStatus
      state={{ ...state, pendingChoices: [reboot('me')] }}
      players={players}
      currentPlayerId="me"
      isReplaying={false}
    />,
  );
  expect(screen.getByText('Choose which way your robot faces')).toBeInTheDocument();
});

it('tells the others who the round waits on after a reboot', () => {
  render(
    <RoundStatus
      state={{ ...state, pendingChoices: [reboot('you')] }}
      players={players}
      currentPlayerId="me"
      isReplaying={false}
    />,
  );
  expect(screen.getByText('You')).toBeInTheDocument();
  expect(screen.getByText('to pick a facing after a reboot')).toBeInTheDocument();
});

it.each([
  ['WEASEL_ROUTINE', 'to choose a Weasel Routine turn'],
  ['SANDBOX_ROUTINE', 'to choose a Sandbox Routine action'],
] as const)('tells the other players who is choosing for %s', (card, message) => {
  render(
    <RoundStatus
      state={{ ...state, pendingChoices: [{ playerId: 'you', registerNumber: 5, card, options: [] }] }}
      players={players}
      currentPlayerId="me"
      isReplaying={false}
    />,
  );
  expect(screen.getByText('Waiting for')).toBeInTheDocument();
  expect(screen.getByText('You')).toBeInTheDocument();
  expect(screen.getByText(message)).toBeInTheDocument();
});

it('shows a player their own prompt when the round waits on several players', () => {
  render(
    <RoundStatus
      state={{ ...state, pendingChoices: [reboot('you'), reboot('me')] }}
      players={players}
      currentPlayerId="me"
      isReplaying={false}
    />,
  );
  expect(screen.getByText('Choose which way your robot faces')).toBeInTheDocument();
});

it('falls back to a generic prompt for a choice it does not know', () => {
  render(
    <RoundStatus
      state={{ ...state, pendingChoices: [{ playerId: 'me', registerNumber: 1, card: 'MOVE_1', options: [] }] }}
      players={players}
      currentPlayerId="me"
      isReplaying={false}
    />,
  );
  expect(screen.getByText('Make your choice')).toBeInTheDocument();
});
