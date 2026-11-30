import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteAccount } from '../../features/auth/api/deleteAccount';
import { DeleteAccountDialog } from '../../features/auth/components/DeleteAccountDialog';

vi.mock('../../features/auth/api/deleteAccount', () => ({ deleteAccount: vi.fn() }));

function renderDialog() {
  const onCancel = vi.fn();
  const onDeleted = vi.fn();
  render(<DeleteAccountDialog onCancel={onCancel} onDeleted={onDeleted} />);
  return { onCancel, onDeleted };
}

/** What the browser sends to a modal dialog when Escape is pressed. */
function pressEscape(dialog: HTMLElement) {
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
}

beforeEach(() => vi.mocked(deleteAccount).mockReset());

describe('DeleteAccountDialog', () => {
  it('opens as a modal that asks me to confirm', async () => {
    renderDialog();

    const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' });
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
  });

  it('closes without deleting anything when I cancel', async () => {
    const { onCancel, onDeleted } = renderDialog();

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('closes with Escape too', async () => {
    const { onCancel } = renderDialog();

    pressEscape(await screen.findByRole('dialog'));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('deletes the account and hands over when I confirm', async () => {
    vi.mocked(deleteAccount).mockResolvedValue(null);
    const { onCancel, onDeleted } = renderDialog();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('shows why it failed and lets me try again', async () => {
    vi.mocked(deleteAccount).mockResolvedValue('Unable to delete your account. Please try again.');
    const { onDeleted } = renderDialog();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to delete your account. Please try again.');
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('locks the buttons while deleting, and Escape cannot interrupt it', async () => {
    let finish: (failure: string | null) => void = () => {};
    vi.mocked(deleteAccount).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { onCancel } = renderDialog();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));

    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    pressEscape(screen.getByRole('dialog'));
    expect(onCancel).not.toHaveBeenCalled();

    await act(async () => finish('Unable to delete your account. Please try again.'));
  });
});
