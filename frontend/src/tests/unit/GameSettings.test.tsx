import { fireEvent, render, screen, within } from '@testing-library/react';
import { GameSettings } from '../../features/game/components/room/game-settings/GameSettings';

describe('GameSettings', () => {
  it('is a Game settings panel with the Worm and the Trojan Horse, both off by default', () => {
    render(<GameSettings value={{}} onChange={vi.fn()} />);
    const panel = screen.getByRole('region', { name: 'Game settings' });
    expect(within(panel).getByRole('heading', { name: 'Game settings' })).toBeInTheDocument();
    expect(within(panel).getByRole('checkbox', { name: 'Worm card in starting decks' })).not.toBeChecked();
    expect(within(panel).getByRole('checkbox', { name: 'Trojan Horse card in starting decks' })).not.toBeChecked();
    expect(within(panel).getAllByText('Off')).toHaveLength(2);
  });

  it('explains each card in words', () => {
    render(<GameSettings value={{}} onChange={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toHaveAccessibleDescription(
      /Reboots your robot the moment it activates/,
    );
    expect(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' })).toHaveAccessibleDescription(
      /Gives you 2 SPAM when it activates/,
    );
  });

  it('uses the card art as the icon of each setting, without repeating its name to screen readers', () => {
    const { container } = render(<GameSettings value={{}} onChange={vi.fn()} />);
    const sources = [...container.querySelectorAll('img')].map((image) => image.getAttribute('src'));
    expect(sources).toEqual([expect.stringContaining('worm'), expect.stringContaining('trojanHorse')]);
    container.querySelectorAll('img').forEach((image) => expect(image).toHaveAttribute('alt', ''));
  });

  it('reports only the option that changed', () => {
    const onChange = vi.fn();
    render(<GameSettings value={{ wormInStartingDecks: true }} onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeChecked();
    expect(screen.getByText('On')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' }));
    expect(onChange).toHaveBeenLastCalledWith({ trojanHorseInStartingDecks: true });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Worm card in starting decks' }));
    expect(onChange).toHaveBeenLastCalledWith({ wormInStartingDecks: false });
  });

  it('can be clicked anywhere on the tile', () => {
    const onChange = vi.fn();
    render(<GameSettings value={{}} onChange={onChange} />);
    fireEvent.click(screen.getByText(/Reboots your robot the moment it activates/));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ wormInStartingDecks: true });
  });

  it('locks the options while a change is being saved', () => {
    const onChange = vi.fn();
    render(<GameSettings value={{}} onChange={onChange} disabled />);
    const worm = screen.getByRole('checkbox', { name: 'Worm card in starting decks' });
    expect(worm).toBeDisabled();
    fireEvent.click(worm);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is read-only without a change handler and says who decides', () => {
    render(<GameSettings value={{ trojanHorseInStartingDecks: true }} />);
    expect(screen.getByText(/The host chose which extra damage cards/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' })).toBeChecked();
  });
});
