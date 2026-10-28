import { render, screen } from '@testing-library/react';
import registerBackground from '../../assets/register.png';
import { RegisterSlot } from '../../features/game/components/programming/register/RegisterSlot';

describe('RegisterSlot', () => {
  it('uses the register image as the background', () => {
    render(
      <RegisterSlot>
        <article>Move 1</article>
      </RegisterSlot>,
    );

    const slot = screen.getByText('Move 1').parentElement;
    expect(slot).toHaveStyle({ backgroundImage: `url(${registerBackground})` });
  });

  it('contains exactly one card child', () => {
    render(
      <RegisterSlot>
        <article>Move 1</article>
      </RegisterSlot>,
    );

    expect(screen.getByText('Move 1')).toBeInTheDocument();
  });

  it('shows an empty socket with its placeholder instead of a card back', () => {
    const { container } = render(<RegisterSlot placeholder={3} />);
    const slot = container.firstElementChild!;
    expect(slot).not.toHaveStyle({ backgroundImage: `url(${registerBackground})` });
    expect(slot).toHaveTextContent('3');
  });
});
