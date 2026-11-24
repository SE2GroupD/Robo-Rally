import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProfileCircle } from '../../features/menu/components/ProfileCircle';

describe('ProfileCircle', () => {
  it('is a round button that opens my profile', async () => {
    const onClick = vi.fn();
    render(<ProfileCircle username="Ada" onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'My Profile' });

    expect(screen.getByTestId('profile-circle')).toHaveClass('rounded-full');
    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('has a visible My Profile label under the circle that is part of the same button', async () => {
    const onClick = vi.fn();
    render(<ProfileCircle username="Ada" onClick={onClick} />);
    const label = screen.getByText('My Profile');
    const circle = screen.getByTestId('profile-circle');

    expect(circle.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(label.closest('button')).toBe(circle.closest('button'));
    await userEvent.click(label);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows the first letter of my username until I choose an avatar', () => {
    render(<ProfileCircle username="ada" onClick={vi.fn()} />);

    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('shows a question mark for an empty username', () => {
    render(<ProfileCircle username="  " onClick={vi.fn()} />);

    expect(screen.getByText('?')).toBeInTheDocument();
  });

  it('shows my chosen avatar picture', () => {
    render(<ProfileCircle username="Ada" pictureSrc="/rocket.svg" onClick={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'My Profile' }).querySelector('img')).toHaveAttribute('src', '/rocket.svg');
    expect(screen.queryByText('A')).not.toBeInTheDocument();
  });

  it('is disabled for a guest and says they need to log in', async () => {
    const onClick = vi.fn();
    render(<ProfileCircle username="Ada" isGuest onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'My Profile' });

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('You need to log in to edit your profile.');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
