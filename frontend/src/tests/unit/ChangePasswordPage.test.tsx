import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ChangePasswordPage } from '../../features/auth/pages/ChangePasswordPage';
import { neon } from '../../features/auth/lib/neon';

vi.mock('../../features/auth/lib/neon', () => ({ neon: { changePassword: vi.fn() } }));
const oldPassword = 'mock-current-secret';
const newPassword = 'mock-new-secret';
function renderPage() {
  return render(
    <MemoryRouter>
      <ChangePasswordPage />
    </MemoryRouter>,
  );
}
async function fill(confirmation = newPassword) {
  await userEvent.type(screen.getByLabelText('Current Password'), oldPassword);
  await userEvent.type(screen.getByLabelText('New Password'), newPassword);
  await userEvent.type(screen.getByLabelText('Confirm New Password'), confirmation);
}
const submit = () => screen.getByRole('button', { name: 'Change Password' });
beforeEach(() => {
  vi.mocked(neon.changePassword).mockReset();
  vi.mocked(neon.changePassword).mockResolvedValue({ data: {}, error: null } as never);
});

it('renders accessible, required, masked password fields and a back link', () => {
  renderPage();
  for (const label of ['Current Password', 'New Password', 'Confirm New Password']) {
    expect(screen.getByLabelText(label)).toBeRequired();
    expect(screen.getByLabelText(label)).toHaveAttribute('type', 'password');
  }
  expect(screen.getByLabelText('Current Password')).toHaveAttribute('autocomplete', 'current-password');
  expect(screen.getByLabelText('New Password')).toHaveAttribute('autocomplete', 'new-password');
  expect(screen.getByRole('link', { name: 'Back to Main Menu' })).toHaveAttribute('href', '/main-menu');
});

it('prevents an empty native form submission', async () => {
  renderPage();
  await userEvent.click(submit());
  expect(neon.changePassword).not.toHaveBeenCalled();
});

it('also rejects required fields when submit is dispatched directly', () => {
  renderPage();
  fireEvent.submit(screen.getByRole('form'));
  expect(screen.getByRole('alert')).toHaveTextContent('Please fill in all password fields.');
  expect(neon.changePassword).not.toHaveBeenCalled();
});

it('rejects a mismatched confirmation', async () => {
  renderPage();
  await fill('different-mock-secret');
  await userEvent.click(submit());
  expect(screen.getByRole('alert')).toHaveTextContent('The new passwords do not match.');
  expect(neon.changePassword).not.toHaveBeenCalled();
});

it('calls the provider, preserves other sessions, confirms success and clears secrets', async () => {
  renderPage();
  await fill();
  await userEvent.click(submit());
  expect(neon.changePassword).toHaveBeenCalledExactlyOnceWith({
    currentPassword: oldPassword,
    newPassword,
    revokeOtherSessions: false,
  });
  expect(await screen.findByRole('status')).toHaveTextContent('Your password was changed successfully.');
  for (const label of ['Current Password', 'New Password', 'Confirm New Password'])
    expect(screen.getByLabelText(label)).toHaveValue('');
});

it.each([
  ['INVALID_PASSWORD', 'The current password is incorrect.'],
  ['PASSWORD_TOO_SHORT', 'The new password does not meet the account password rules.'],
  ['PASSWORD_TOO_LONG', 'The new password does not meet the account password rules.'],
  ['PASSWORD_TOO_WEAK', 'The new password does not meet the account password rules.'],
  ['SESSION_EXPIRED', 'Your session has expired.'],
  ['UNAUTHORIZED', 'Your session has expired.'],
  ['UNKNOWN', 'Unable to change your password.'],
])('maps provider error %s without exposing its message', async (code, message) => {
  vi.mocked(neon.changePassword).mockResolvedValue({ data: null, error: { code, message: newPassword } } as never);
  renderPage();
  await fill();
  await userEvent.click(submit());
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.queryByText(newPassword)).not.toBeInTheDocument();
});

it('handles a 401 response without a specific provider code', async () => {
  vi.mocked(neon.changePassword).mockResolvedValue({ data: null, error: { status: 401 } } as never);
  renderPage();
  await fill();
  await userEvent.click(submit());
  expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired.');
});

it('handles network failures without displaying or logging secrets and allows retry', async () => {
  const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')];
  try {
    vi.mocked(neon.changePassword).mockRejectedValueOnce(new Error(oldPassword + newPassword));
    renderPage();
    await fill();
    await userEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the authentication service.');
    expect(document.body.textContent).not.toContain(oldPassword);
    expect(document.body.textContent).not.toContain(newPassword);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(submit()).toBeEnabled();
    await fill();
    await userEvent.click(submit());
    expect(await screen.findByRole('status')).toBeInTheDocument();
  } finally {
    spies.forEach((spy) => spy.mockRestore());
  }
});

it('blocks double submissions and disables fields until the request finishes', async () => {
  let resolve!: (value: unknown) => void;
  vi.mocked(neon.changePassword).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }) as never,
  );
  renderPage();
  await fill();
  fireEvent.submit(screen.getByRole('form'));
  fireEvent.submit(screen.getByRole('form'));
  expect(neon.changePassword).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Changing password...' })).toBeDisabled();
  expect(screen.getByLabelText('Current Password')).toBeDisabled();
  await act(async () => resolve({ data: {}, error: null }));
  expect(submit()).toBeEnabled();
});
