import { createRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { HostBattlePage } from '../../features/game/pages/HostBattlePage';
import { RacePodium } from '../../features/game/components/gameplay/match-results/RacePodium';
import { RacePlayerWidget } from '../../features/game/components/gameplay/race-progress/RacePlayerWidget';
import { Map } from '../../features/game/components/map/Map';
import { fireEvent, render, screen } from '@testing-library/react';
import { CardPiles } from '../../features/game/components/programming/CardPiles';
import { ProgrammingCard } from '../../features/game/components/programming/ProgrammingCard';
import { RegisterSlot } from '../../features/game/components/programming/register/RegisterSlot';
import { Robot } from '../../features/game/components/map/objects/Robot';
import { RoundStatus } from '../../features/game/components/gameplay/RoundStatus';
import { MatchResultsDialog } from '../../features/game/components/gameplay/match-results/MatchResultsDialog';
import { ResultRobot } from '../../features/game/components/gameplay/match-results/ResultRobot';
import { AVATAR_MAP } from '../../features/game/data/avatars';
import { toTileData } from '../../features/game/data/serverTiles';
import type { AvatarId } from '../../features/game/types/Board';
import type { BoardStateDto, TileDto } from '../../features/game/types/GameStateDto';
import type { MatchResults } from '../../features/game/types/MatchResults';

describe('card piles', () => {
  it('uses the singular for a single card', () => {
    render(<CardPiles drawPileCount={1} discardPileCount={1} />);
    expect(screen.getByRole('region', { name: 'Draw pile' })).toHaveTextContent('1 card');
    expect(screen.getByRole('region', { name: 'Discard pile' })).toHaveTextContent('1 card');
    expect(screen.getByRole('region', { name: 'Discard pile' })).not.toHaveTextContent('cards');
  });
});

describe('programming cards', () => {
  it('draws SPAM with its artwork and a red ring that marks it as a damage card', () => {
    render(<ProgrammingCard type="SPAM" />);
    const card = screen.getByRole('button', { name: 'SPAM' });
    expect(card.querySelector('img')).toHaveAttribute('alt', 'SPAM');
    expect(card).toHaveAttribute('data-damage', 'true');
    expect(card).toHaveClass('ring-red-600/80');
  });

  it('does not mark programming cards as damage', () => {
    render(<ProgrammingCard type="POWER_UP" />);
    const card = screen.getByRole('button');
    expect(card).not.toHaveAttribute('data-damage');
    expect(card).not.toHaveClass('ring-red-600/80');
  });

  it('falls back to a blue text card for a programming card without artwork', () => {
    render(<ProgrammingCard type={'MYSTERY' as never} />);
    expect(screen.getByRole('button')).toHaveClass('border-blue-600');
  });
});

describe('register slots', () => {
  it.each([
    ['fill', 'h-full'],
    ['small', 'h-[72px]'],
    ['default', 'h-[144px]'],
  ] as const)('sizes a %s slot', (size, className) => {
    const { container } = render(<RegisterSlot size={size} />);
    expect(container.firstChild).toHaveClass(className);
  });
});

describe('robot artwork', () => {
  it('falls back to the first robot for an unknown avatar', () => {
    render(<Robot avatarId={9 as AvatarId} />);
    expect(screen.getByAltText('Robot Player 9')).toHaveAttribute('src', AVATAR_MAP[1]);
  });

  it.each([null, 9])('shows a placeholder on the results screen for avatar %s', (avatarId) => {
    render(<ResultRobot avatarId={avatarId} className="" />);
    expect(screen.getByLabelText('Robot unavailable')).toHaveTextContent('?');
  });
});

describe('round status', () => {
  const players = [
    { playerId: 'me', playerName: 'Ada', avatarId: 1 },
    { playerId: 'b', playerName: 'Bob', avatarId: 2 },
    { playerId: 'c', playerName: 'Cy', avatarId: 3 },
  ];
  const state = { round: 4, winner: null, lockedInPlayerIds: ['me'], pendingChoices: [] } as unknown as BoardStateDto;
  const weasel = (playerId: string) => ({ playerId, registerNumber: 2, card: 'WEASEL_ROUTINE', options: [] });

  it('lists everyone still choosing once the player has locked in', () => {
    render(<RoundStatus state={state} players={players} currentPlayerId="me" isReplaying={false} />);
    expect(screen.getByText('Waiting for')).toBeInTheDocument();
    expect(screen.getByText('Bob, Cy')).toBeInTheDocument();
  });

  it('names the round being replayed, even one stopped for a choice', () => {
    const replaying = { ...state, lastResolution: { round: 4, startingRobots: [], steps: [] } } as BoardStateDto;
    render(<RoundStatus state={replaying} players={players} currentPlayerId="me" isReplaying />);
    expect(screen.getByText('Round 4')).toBeInTheDocument();
    expect(screen.getByText(/Resolving moves/)).toBeInTheDocument();
  });

  it('asks the player for their Weasel Routine turn while the round waits on them', () => {
    const waiting = { ...state, pendingChoices: [weasel('me')] } as BoardStateDto;
    render(<RoundStatus state={waiting} players={players} currentPlayerId="me" isReplaying={false} />);
    expect(screen.getByText('Choose your Weasel Routine turn')).toBeInTheDocument();
  });

  it('asks for a Sandbox Routine action, and tells everyone else the round waits for one', () => {
    const sandbox = { playerId: 'me', registerNumber: 1, card: 'SANDBOX_ROUTINE', options: [] };
    const waiting = { ...state, pendingChoices: [sandbox] } as BoardStateDto;
    const { rerender } = render(<RoundStatus state={waiting} players={players} currentPlayerId="me" isReplaying={false} />);
    expect(screen.getByText('Choose your Sandbox Routine action')).toBeInTheDocument();

    rerender(<RoundStatus state={waiting} players={players} currentPlayerId="b" isReplaying={false} />);
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('to choose a Sandbox Routine action')).toBeInTheDocument();
  });

  it('tells everyone else who the round is waiting on', () => {
    const waiting = { ...state, pendingChoices: [weasel('b'), weasel('c')] } as BoardStateDto;
    render(<RoundStatus state={waiting} players={players} currentPlayerId="me" isReplaying={false} />);
    expect(screen.getByText('Bob, Cy')).toBeInTheDocument();
    expect(screen.getByText('to choose a Weasel Routine turn')).toBeInTheDocument();
  });
});

describe('match results dialog', () => {
  const results: MatchResults = {
    winnerId: 'ghost',
    courseName: 'Extra Crispy',
    round: 7,
    totalCheckpoints: 3,
    standings: [{ playerId: 'me', playerName: 'Ada', avatarId: 1, completedCheckpoints: 2, rank: 1 }],
  };

  function dialog(busy: boolean) {
    const onDismiss = vi.fn();
    const onWatchReplay = vi.fn();
    render(
      <MatchResultsDialog
        results={results}
        currentPlayerId="me"
        open
        busy={busy}
        error=""
        returnFocusRef={createRef()}
        onDismiss={onDismiss}
        onWatchReplay={onWatchReplay}
        onLeave={vi.fn()}
      />,
    );
    return { onDismiss, onWatchReplay };
  }

  it('names an unknown winner when they already left the room', () => {
    dialog(false);
    expect(screen.getByRole('heading', { name: 'Unknown player wins!' })).toBeInTheDocument();
  });

  it('closes on Escape, unless an action is still running', () => {
    const { onDismiss } = dialog(true);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('starts the read-only match replay from the completed results', () => {
    const { onDismiss, onWatchReplay } = dialog(false);
    fireEvent.click(screen.getByRole('button', { name: 'Watch replay' }));
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onWatchReplay).toHaveBeenCalledOnce();
  });
});

describe('server tiles', () => {
  it('fills in missing wall sides and conveyor speed', () => {
    const tile = toTileData({ x: 1, y: 2, walls: { north: true }, conveyor: { direction: 'EAST' } } as TileDto);
    expect(tile.walls).toEqual({ north: true, east: false, south: false, west: false });
    expect(tile.conveyor).toEqual({ direction: 'EAST', isExpress: false });

    const other = toTileData({
      x: 0,
      y: 0,
      walls: { east: true, south: true, west: true },
      conveyor: { direction: 'WEST', express: true },
    } as TileDto);
    expect(other.walls).toEqual({ north: false, east: true, south: true, west: true });
    expect(other.conveyor?.isExpress).toBe(true);
  });

  it('keeps a push panel and drops absent features', () => {
    const pushPanel = { direction: 'NORTH' as const, activeRegisters: [2] };
    expect(toTileData({ x: 0, y: 0, pushPanel } as TileDto).pushPanel).toEqual(pushPanel);
    expect(toTileData({ x: 0, y: 0, pushPanel: null } as unknown as TileDto)).toMatchObject({
      pushPanel: undefined,
      walls: undefined,
    });
  });
});

describe('host battle page', () => {
  it('opens a room with every seat as soon as the page shows', () => {
    const onCreate = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <HostBattlePage username="Ada" room={null} error="" onCreate={onCreate} onBack={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Opening your arena…')).toBeInTheDocument();
    expect(onCreate).toHaveBeenCalledExactlyOnceWith(6);
    // A re-render while the room is being opened does not ask again.
    rerender(
      <MemoryRouter>
        <HostBattlePage username="Ada" room={null} error="" onCreate={onCreate} onBack={vi.fn()} />
      </MemoryRouter>,
    );
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it('offers a retry and a way back when the room could not be created', () => {
    const onCreate = vi.fn();
    const onBack = vi.fn();
    render(
      <MemoryRouter>
        <HostBattlePage username="Ada" room={null} error="Could not create a room." onCreate={onCreate} onBack={onBack} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create a room.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onCreate).toHaveBeenLastCalledWith(6);
    expect(onCreate).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Retreat to Base' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('race podium', () => {
  it('marks a shared place as tied', () => {
    const standings = [
      { playerId: 'a', playerName: 'Ada', avatarId: 1, completedCheckpoints: 2, rank: 1 },
      { playerId: 'b', playerName: 'Bob', avatarId: 2, completedCheckpoints: 2, rank: 1 },
    ];
    render(
      <RacePodium results={{ winnerId: 'a', courseName: 'X', round: 3, totalCheckpoints: 3, standings }} currentPlayerId="a" />,
    );
    expect(screen.getByRole('region', { name: '1st place' })).toHaveTextContent('Tied');
  });
});

describe('race standings tooltip', () => {
  it('says when the player is ready', () => {
    render(
      <RacePlayerWidget
        player={{ playerId: 'a', playerName: 'Ada', avatarId: 1, completedCheckpoints: 0, rank: 1 }}
        totalCheckpoints={3}
        isCurrentPlayer={false}
        ready
      />,
    );
    fireEvent.mouseEnter(screen.getByRole('button'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('· Ready');
  });
});

describe('map dragging', () => {
  it('shows a grabbing cursor while the board is dragged', () => {
    render(<Map width={2} height={2} tiles={[]} robots={[]} />);
    const map = screen.getByRole('region', { name: 'Game map' });
    map.setPointerCapture = vi.fn();
    expect(map).toHaveClass('cursor-grab');
    fireEvent.pointerDown(map, { button: 0, isPrimary: true, pointerId: 1 });
    expect(map).toHaveClass('cursor-grabbing');
  });
});
