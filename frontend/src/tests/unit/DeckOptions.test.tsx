import { fireEvent, render, screen } from '@testing-library/react';
import { DeckOptionsSelection, DeckOptionsSummary } from '../../features/game/components/room/deck-options/DeckOptionsSelection';

describe('DeckOptionsSelection', () => {
  it('offers the Worm and the Trojan Horse as two checkboxes, both off by default', () => {
    render(<DeckOptionsSelection value={{}} onChange={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' })).not.toBeChecked();
  });

  it('explains each card in a tooltip instead of taking up room', () => {
    render(<DeckOptionsSelection value={{}} onChange={vi.fn()} />);
    expect(screen.getByLabelText('Worm card in starting decks').closest('label')).toHaveAttribute(
      'title',
      expect.stringContaining('reboots at once'),
    );
    expect(screen.getByLabelText('Trojan Horse card in starting decks').closest('label')).toHaveAttribute(
      'title',
      expect.stringContaining('2 SPAM'),
    );
  });

  it('reports only the option that changed', () => {
    const onChange = vi.fn();
    render(<DeckOptionsSelection value={{ wormInStartingDecks: true }} onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeChecked();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' }));
    expect(onChange).toHaveBeenLastCalledWith({ trojanHorseInStartingDecks: true });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Worm card in starting decks' }));
    expect(onChange).toHaveBeenLastCalledWith({ wormInStartingDecks: false });
  });

  it('can be disabled', () => {
    render(<DeckOptionsSelection value={{}} onChange={vi.fn()} disabled />);
    expect(screen.getByRole('checkbox', { name: 'Worm card in starting decks' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Trojan Horse card in starting decks' })).toBeDisabled();
  });
});

describe('DeckOptionsSummary', () => {
  it('says nothing when no damage card is in the decks', () => {
    const { container } = render(<DeckOptionsSummary />);
    expect(container).toBeEmptyDOMElement();
    render(<DeckOptionsSummary wormInStartingDecks={false} trojanHorseInStartingDecks={false} />);
    expect(screen.queryByLabelText('Damage cards in starting decks')).not.toBeInTheDocument();
  });

  it('names the cards that are in the decks in one line', () => {
    render(<DeckOptionsSummary wormInStartingDecks />);
    expect(screen.getByLabelText('Damage cards in starting decks')).toHaveTextContent('Starting decks also hold: Worm.');
  });
});
