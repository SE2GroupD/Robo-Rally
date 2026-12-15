import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProgrammingPhase } from '../../features/game/components/programming/ProgrammingPhase';
import { ProgramRegisters } from '../../features/game/components/programming/register/ProgramRegisters';
import { SoundToggle } from '../../features/game/components/gameplay/SoundToggle';
import { MapLayout } from '../../features/game/components/map/MapLayout';
import { playSound, setSoundOn } from '../../features/game/hooks/useSound';
import { useCheckpointBursts } from '../../features/game/hooks/useCheckpointBursts';
import { fetchPlayerHand } from '../../features/game/api/gameApi';
import { defaultMapLayout } from '../fixtures/mapLayouts';
import type { CardType } from '../../features/game/types/CardType';
import type { MapRobot } from '../../features/game/components/map/Map';

vi.mock('../../features/game/api/gameApi', () => ({ fetchPlayerHand: vi.fn(), submitProgramRegister: vi.fn() }));

// A fake Web Audio context that records the notes it is asked to play.
const started: number[] = [];
class FakeAudioContext {
  currentTime = 0;
  destination = {};
  createOscillator() {
    return {
      type: '',
      frequency: { value: 0 },
      connect: (node: unknown) => node,
      start: () => started.push(1),
      stop: vi.fn(),
    };
  }
  createGain() {
    return {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: (node: unknown) => node,
    };
  }
}

beforeEach(() => {
  started.length = 0;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  act(() => setSoundOn(true));
});
afterEach(() => {
  act(() => setSoundOn(false));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('sound', () => {
  it('plays synthesized notes only while sound is on', () => {
    playSound('checkpoint');
    expect(started).toHaveLength(3);
    act(() => setSoundOn(false));
    playSound('checkpoint');
    expect(started).toHaveLength(3);
  });

  it('stays silent in a browser without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    playSound('snap');
    expect(started).toHaveLength(0);
  });

  it('remembers the setting, and still works when storage is blocked', async () => {
    act(() => setSoundOn(false));
    expect(localStorage.getItem('roborally.sound')).toBe('off');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => act(() => setSoundOn(true))).not.toThrow();
  });

  it.each([
    ['on', true],
    ['off', false],
  ])('starts from the remembered setting (%s)', async (stored, on) => {
    localStorage.setItem('roborally.sound', stored);
    vi.resetModules();
    const { SoundToggle: FreshToggle } = await import('../../features/game/components/gameplay/SoundToggle');
    render(<FreshToggle />);
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', String(on));
  });

  it('starts muted when storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.resetModules();
    const { SoundToggle: FreshToggle } = await import('../../features/game/components/gameplay/SoundToggle');
    render(<FreshToggle />);
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('is switched with the header toggle', () => {
    render(<SoundToggle />);
    const toggle = screen.getByRole('button', { name: 'Sound' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveAttribute('title', 'Sound off');
  });
});

describe('checkpoint bursts', () => {
  const progress = (completed: number[]) => [
    { playerId: 'a', nextCheckpoint: completed.length + 1, completedCheckpoints: completed },
  ];

  it('celebrates a newly reached checkpoint for a moment, but not the progress the game opened with', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value }) => useCheckpointBursts(value), {
      initialProps: { value: undefined as ReturnType<typeof progress> | undefined },
    });
    rerender({ value: progress([1]) });
    expect(result.current.size).toBe(0);
    rerender({ value: progress([1]) });
    expect(result.current.size).toBe(0);
    rerender({ value: progress([1, 2]) });
    expect(result.current.has('a')).toBe(true);
    expect(started).toHaveLength(3);
    act(() => vi.advanceTimersByTime(1800));
    expect(result.current.has('a')).toBe(false);
    rerender({ value: [...progress([1, 2]), { playerId: 'new', nextCheckpoint: 1, completedCheckpoints: [] }] });
    expect(result.current.size).toBe(0);
    vi.useRealTimers();
  });
});

describe('robots on the board', () => {
  const robot = (direction: MapRobot['direction'], extra: Partial<MapRobot> = {}): MapRobot => ({
    playerId: 'a',
    x: 4,
    y: 4,
    direction,
    avatarId: 1,
    hue: 0,
    ...extra,
  });
  const rotation = () => screen.getByAltText('Robot Player 1').style.transform;

  it('turn the short way round, in either direction', () => {
    const { rerender } = render(<MapLayout layout={defaultMapLayout} robots={[robot('SOUTH')]} />);
    expect(rotation()).toBe('rotate(0deg)');
    rerender(<MapLayout layout={defaultMapLayout} robots={[robot('EAST')]} />);
    expect(rotation()).toBe('rotate(-90deg)');
    rerender(<MapLayout layout={defaultMapLayout} robots={[robot('SOUTH')]} />);
    expect(rotation()).toBe('rotate(0deg)');
    rerender(<MapLayout layout={defaultMapLayout} robots={[robot('WEST')]} />);
    expect(rotation()).toBe('rotate(90deg)');
  });

  it('show the card they are playing and celebrate a checkpoint', () => {
    const { container } = render(
      <MapLayout layout={defaultMapLayout} robots={[robot('SOUTH', { playedCard: 'MOVE_2', celebrating: true })]} />,
    );
    expect(screen.getByLabelText('Played Move 2')).toHaveTextContent('Move 2');
    expect(container.querySelector('.game-checkpoint-burst')).toBeInTheDocument();
  });
});

describe('register playback', () => {
  it('lights the running register and dims the ones already run', () => {
    render(<ProgramRegisters cards={['MOVE_1', 'MOVE_2', null, null, null]} activeIndex={1} />);
    const slots = within(screen.getByRole('list', { name: 'Program Register' })).getAllByRole('listitem');
    expect(slots[1]).toHaveAttribute('aria-current', 'step');
    expect(slots[0]).toHaveClass('opacity-45');
    expect(slots[2]).not.toHaveClass('opacity-45');
  });

  it('follows the replay in the programming console', async () => {
    render(<ProgrammingPhase roomId="room" round={null} activeRegister={3} />);
    expect(screen.getByRole('listitem', { name: 'Program Register slot 3' })).toHaveAttribute('aria-current', 'step');
  });
});

describe('cards flying into registers', () => {
  const cards: CardType[] = ['MOVE_1', 'MOVE_1', 'TURN_LEFT', 'TURN_RIGHT', 'MOVE_2', 'MOVE_3', 'POWER_UP', 'AGAIN', 'U_TURN'];
  const handCard = (slot: number) => within(screen.getByRole('listitem', { name: `Hand slot ${slot}` })).getByRole('button');
  const nextFrame = () => act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));

  beforeEach(() => {
    vi.mocked(fetchPlayerHand).mockResolvedValue({
      cards,
      drawPileCount: 4,
      discardPileCount: 0,
      playerId: 'p',
      lockedRegisters: [],
      isLockedIn: false,
    });
  });

  it('animates from the hand slot and clicks when it lands', async () => {
    const flight = { onfinish: null as null | (() => void) };
    const animate = vi.fn(() => flight);
    HTMLElement.prototype.animate = animate as never;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    render(<ProgrammingPhase roomId="room" round={1} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn Left' }));
    await nextFrame();
    expect(animate).toHaveBeenCalledOnce();
    expect(started).toHaveLength(0);
    flight.onfinish!();
    expect(started).toHaveLength(2);
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
  });

  it('flies an Again to the second register, the first that can hold it', async () => {
    const animate = vi.fn(() => ({ onfinish: null }));
    HTMLElement.prototype.animate = animate as never;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    render(<ProgrammingPhase roomId="room" round={1} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Again' }));
    await nextFrame();
    expect(animate).toHaveBeenCalledOnce();
    expect(within(screen.getByRole('listitem', { name: 'Program Register slot 1' })).queryByRole('button')).toBeNull();
    expect(within(screen.getByRole('listitem', { name: 'Program Register slot 2' })).getByRole('button')).toBeInTheDocument();
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
  });

  it('just clicks into place when motion is reduced or the browser cannot animate', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<ProgrammingPhase roomId="room" round={1} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn Left' }));
    await nextFrame();
    expect(started).toHaveLength(2);
  });

  it('does nothing more once the registers are full or the screen is gone', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { unmount } = render(<ProgrammingPhase roomId="room" round={1} />);
    await screen.findByRole('button', { name: 'Turn Left' });
    for (let slot = 1; slot <= 5; slot++) await userEvent.click(handCard(slot));
    await nextFrame();
    started.length = 0;
    await userEvent.click(handCard(6));
    await nextFrame();
    expect(started).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    // Unmount before the frame queued by the click can run.
    fireEvent.click(handCard(1), { detail: 1 });
    unmount();
    await nextFrame();
    expect(started).toHaveLength(0);
  });
});
