import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProfileMenu } from '../../features/menu/components/ProfileMenu';

function renderMenu(props: { username?: string; pictureSrc?: string; isGuest?: boolean } = {}) {
  const onEditProfile = vi.fn();
  const onLogout = vi.fn();
  const onChangePassword = vi.fn();
  const onDeleteAccount = vi.fn();
  render(
    <div>
      <button type="button">Elsewhere</button>
      <ProfileMenu
        username={props.username ?? 'Ada'}
        pictureSrc={props.pictureSrc}
        isGuest={props.isGuest}
        onEditProfile={onEditProfile}
        onChangePassword={onChangePassword}
        onLogout={onLogout}
        onDeleteAccount={onDeleteAccount}
      />
    </div>,
  );
  return {
    onEditProfile,
    onChangePassword,
    onLogout,
    onDeleteAccount,
    trigger: screen.getByRole('button', { name: 'My Profile' }),
  };
}

describe('ProfileMenu picture', () => {
  it('is a round picture with a visible My Profile label in the same button', () => {
    const { trigger } = renderMenu();
    const label = screen.getByText('My Profile');
    const circle = screen.getByTestId('profile-circle');

    expect(circle).toHaveClass('rounded-full');
    expect(circle.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(label.closest('button')).toBe(trigger);
  });

  it('shows the first letter of my username until there is a picture', () => {
    renderMenu({ username: 'ada' });

    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('shows a question mark for an empty username', () => {
    renderMenu({ username: '  ' });

    expect(screen.getByText('?')).toBeInTheDocument();
  });

  it('shows my picture', () => {
    const { trigger } = renderMenu({ pictureSrc: '/rocket.svg' });

    expect(trigger.querySelector('img')).toHaveAttribute('src', '/rocket.svg');
    expect(screen.queryByText('A')).not.toBeInTheDocument();
  });
});

describe('ProfileMenu menu', () => {
  it('is closed until I click the profile', async () => {
    const { trigger } = renderMenu();

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(trigger);

    expect(screen.getByRole('menu', { name: 'Profile menu' })).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('offers Edit Profile, then Change Password, then Log Out then Delete Account', async () => {
    const { trigger } = renderMenu({ username: 'Ada' });

    await userEvent.click(trigger);

    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
      'Edit Profile',
      'Change Password',
      'Log Out',
      'Delete Account',
    ]);
    expect(screen.getByText('Robot, avatar and bio')).toBeInTheDocument();
    expect(screen.getByText('Signed in as')).toHaveTextContent('Signed in as Ada');
  });

  it('puts the keyboard focus on the first item when it opens', async () => {
    const { trigger } = renderMenu();

    await userEvent.click(trigger);

    expect(screen.getByRole('menuitem', { name: 'Edit Profile' })).toHaveFocus();
  });

  it('opens my profile and closes the menu when I choose Edit Profile', async () => {
    const { trigger, onEditProfile, onLogout } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit Profile' }));

    expect(onEditProfile).toHaveBeenCalledTimes(1);
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens Change Password and closes the menu when I choose it', async () => {
    const { trigger, onChangePassword, onEditProfile, onLogout } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Change Password' }));

    expect(onChangePassword).toHaveBeenCalledTimes(1);
    expect(onEditProfile).not.toHaveBeenCalled();
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('logs me out and closes the menu when I choose Log Out', async () => {
    const { trigger, onEditProfile, onLogout } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Log Out' }));

    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(onEditProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('asks to delete my account and closes the menu when I choose Delete Account', async () => {
    const { trigger, onDeleteAccount, onLogout } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete Account' }));

    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes when I click the profile again', async () => {
    const { trigger } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.click(trigger);

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes with Escape and puts the focus back on the profile', async () => {
    const { trigger } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes when I click somewhere else', async () => {
    const { trigger } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes when I tab away from the menu', async () => {
    const { trigger } = renderMenu();
    await userEvent.click(trigger);

    await userEvent.tab();

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('moves between the items with the arrow keys', async () => {
    const { trigger } = renderMenu();
    await userEvent.click(trigger);
    const edit = screen.getByRole('menuitem', { name: 'Edit Profile' });
    const password = screen.getByRole('menuitem', { name: 'Change Password' });
    const logout = screen.getByRole('menuitem', { name: 'Log Out' });
    const deleteAccount = screen.getByRole('menuitem', { name: 'Delete Account' });

    await userEvent.keyboard('{ArrowDown}');
    expect(password).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(logout).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(deleteAccount).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(edit).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(deleteAccount).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(edit).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(deleteAccount).toHaveFocus();
  });

  it('does not open for a guest, and says they need to log in', async () => {
    const { trigger } = renderMenu({ isGuest: true });

    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAccessibleDescription('You need to log in to edit your profile.');
    await userEvent.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
