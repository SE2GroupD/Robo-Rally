import { act, fireEvent, render, screen } from '@testing-library/react';
import { RacePlayerWidget } from '../../features/game/components/gameplay/race-progress/RacePlayerWidget';

const ada = { playerId: 'a', playerName: 'Ada', avatarId: 2, completedCheckpoints: 1, rank: 1 };

function renderWidget(props: Partial<Parameters<typeof RacePlayerWidget>[0]> = {}) {
  render(<RacePlayerWidget player={ada} totalCheckpoints={3} isCurrentPlayer={false} ready={false} {...props} />);
  return screen.getByRole('button', { name: /^Ada/ });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('summarises the player for screen readers', () => {
  expect(renderWidget({ isCurrentPlayer: true, ready: true })).toHaveAccessibleName(
    'Ada (You), place 1, 1 of 3 checkpoints completed, next checkpoint 2, Ready',
  );
});

it('shows details on hover and hides them shortly after the pointer leaves', () => {
  const trigger = renderWidget();
  fireEvent.mouseEnter(trigger);
  expect(screen.getByRole('tooltip')).toHaveTextContent('Place 1 · 1/3 checkpoints · Not ready');

  fireEvent.mouseLeave(trigger);
  act(() => vi.advanceTimersByTime(100));
  // Moving onto the tooltip itself keeps it open.
  fireEvent.mouseEnter(screen.getByRole('tooltip'));
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  fireEvent.mouseLeave(screen.getByRole('tooltip'));
  act(() => vi.advanceTimersByTime(150));
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('keeps the tooltip while the trigger has keyboard focus, and closes it with Escape', () => {
  const trigger = renderWidget({ isCurrentPlayer: true });
  act(() => trigger.focus());
  expect(screen.getByRole('tooltip')).toHaveTextContent('Ada · You');

  fireEvent.mouseLeave(trigger);
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByRole('tooltip')).toBeInTheDocument();

  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(screen.getByRole('tooltip')).toBeInTheDocument();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

  act(() => trigger.blur());
  act(() => vi.advanceTimersByTime(150));
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('follows the trigger on scroll while focused, and closes on scroll otherwise', () => {
  const trigger = renderWidget();
  act(() => trigger.focus());
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ left: 40, bottom: 100 } as DOMRect);
  fireEvent.scroll(window);
  expect(screen.getByRole('tooltip')).toHaveStyle({ left: '40px', top: '108px' });

  fireEvent.click(trigger);
  act(() => trigger.blur());
  fireEvent.mouseEnter(trigger);
  fireEvent(window, new Event('resize'));
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('shows a placeholder when the player has no robot yet', () => {
  render(<RacePlayerWidget player={{ ...ada, avatarId: null }} totalCheckpoints={3} isCurrentPlayer={false} ready={false} />);
  expect(screen.getByText('?')).toBeInTheDocument();
  expect(screen.getByText('Choosing cards')).toBeInTheDocument();
});

it('puts the robot name first, above the player name', () => {
  render(
    <RacePlayerWidget player={{ ...ada, robotName: 'Smash Bot' }} totalCheckpoints={3} isCurrentPlayer={false} ready={false} />,
  );
  const trigger = screen.getByRole('button', {
    name: 'Smash Bot (Ada), place 1, 1 of 3 checkpoints completed, next checkpoint 2, Not ready',
  });
  expect(trigger).toHaveTextContent(/Smash BotAda/);
  expect(screen.getByText('Smash Bot')).toHaveClass('text-hazard');
  fireEvent.mouseEnter(trigger);
  expect(screen.getByRole('tooltip')).toHaveTextContent('Smash Bot (Ada)');
});

it('names the checkpoint to reach next, since they only count in order', () => {
  const widget = renderWidget({ player: { ...ada, completedCheckpoints: 0 } });
  expect(widget).toHaveTextContent('Next 1');
});

it('says when every checkpoint has been reached', () => {
  const widget = renderWidget({ player: { ...ada, completedCheckpoints: 3 } });
  expect(widget).toHaveTextContent('All reached');
  expect(widget).toHaveAccessibleName('Ada, place 1, 3 of 3 checkpoints completed, Not ready');
});

describe('programming progress', () => {
  it('shows how many of the 5 registers are filled while the player is still programming', () => {
    const trigger = renderWidget({ registerProgress: { filled: 3, submitted: false } });

    expect(trigger).toHaveAccessibleName(
      'Ada, place 1, 1 of 3 checkpoints completed, next checkpoint 2, 3 of 5 registers filled, not submitted',
    );
    expect(screen.getByText('3 / 5')).toBeInTheDocument();
    expect(screen.getByText('Programming')).toBeInTheDocument();
    expect(screen.queryByText('Submitted')).not.toBeInTheDocument();
    expect(screen.getByTestId('register-pips').children).toHaveLength(5);
  });

  it('tells 5 / 5 apart from a submitted program', () => {
    const { unmount } = render(
      <RacePlayerWidget
        player={ada}
        totalCheckpoints={3}
        isCurrentPlayer={false}
        ready={false}
        registerProgress={{ filled: 5, submitted: false }}
      />,
    );
    expect(screen.getByText('5 / 5')).toBeInTheDocument();
    expect(screen.getByText('Programming')).toBeInTheDocument();
    expect(screen.queryByText('Submitted')).not.toBeInTheDocument();
    unmount();

    renderWidget({ registerProgress: { filled: 5, submitted: true } });

    expect(screen.getByText('5 / 5')).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /5 of 5 registers filled, submitted$/ })).toBeInTheDocument();
  });

  it('shows the count in the tooltip too', () => {
    const trigger = renderWidget({ registerProgress: { filled: 2, submitted: false } });

    fireEvent.mouseEnter(trigger);

    expect(screen.getByRole('tooltip')).toHaveTextContent('Place 1 · 1/3 checkpoints · 2/5 registers · Programming');
  });

  it('keeps the ready status when no progress is given', () => {
    const trigger = renderWidget({ ready: true });

    expect(trigger).toHaveAccessibleName(/, Ready$/);
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.queryByTestId('register-pips')).not.toBeInTheDocument();
  });
});
