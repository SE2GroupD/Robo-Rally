import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as profileApi from '../../features/game/api/profileApi';
import { ProfilePage } from '../../features/game/pages/ProfilePage';

vi.mock('../../features/game/api/profileApi', () => ({
  fetchMyProfile: vi.fn(),
  saveMyProfile: vi.fn(),
}));

const empty = { favouriteRobot: null, avatarId: null, bio: null };

function renderPage(onBack = vi.fn()) {
  render(<ProfilePage username="Ada" onBack={onBack} />);
  return onBack;
}

beforeEach(() => {
  vi.mocked(profileApi.fetchMyProfile).mockReset().mockResolvedValue(empty);
  vi.mocked(profileApi.saveMyProfile).mockReset();
});

describe('ProfilePage', () => {
  it('shows my username and an empty profile after registration', async () => {
    renderPage();

    expect(await screen.findByText('Ada', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByLabelText('Bio')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Robot 1' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Avatar Star' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('marks "No avatar" as chosen until I pick an avatar, and says the robot is shown instead', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');

    expect(screen.getByRole('button', { name: 'No avatar' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/your favourite robot is shown instead/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Avatar Rocket' }));

    expect(screen.getByRole('button', { name: 'No avatar' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Avatar Rocket' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('removes my avatar when I choose "No avatar" and saves that', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: 2, avatarId: 3, bio: null });
    vi.mocked(profileApi.saveMyProfile).mockResolvedValue({ favouriteRobot: 2, avatarId: null, bio: null });
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');
    expect(screen.getByRole('button', { name: 'Avatar Gear' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'No avatar' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(profileApi.saveMyProfile).toHaveBeenCalledWith({ favouriteRobot: 2, avatarId: null, bio: null });
    expect(screen.getByRole('button', { name: 'Avatar Gear' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('offers the six robots and the preset avatars', async () => {
    renderPage();
    await screen.findByLabelText('Bio');

    expect(screen.getAllByRole('button', { name: /^Robot \d$/ })).toHaveLength(6);
    expect(screen.getAllByRole('button', { name: /^Avatar / })).toHaveLength(8);
  });

  it('shows what I saved before', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: 4, avatarId: 2, bio: 'Hello there' });
    renderPage();

    expect(await screen.findByDisplayValue('Hello there')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Robot 4' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Avatar Rocket' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves only when I confirm, then tells me it was saved', async () => {
    vi.mocked(profileApi.saveMyProfile).mockResolvedValue({ favouriteRobot: 3, avatarId: 5, bio: 'Fast' });
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');

    await user.click(screen.getByRole('button', { name: 'Robot 3' }));
    await user.click(screen.getByRole('button', { name: 'Avatar Shield' }));
    await user.type(screen.getByLabelText('Bio'), 'Fast');
    expect(profileApi.saveMyProfile).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(profileApi.saveMyProfile).toHaveBeenCalledWith({ favouriteRobot: 3, avatarId: 5, bio: 'Fast' });
    expect(await screen.findByRole('status')).toHaveTextContent('Profile saved.');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('hides the confirmation once I edit again', async () => {
    vi.mocked(profileApi.saveMyProfile).mockResolvedValue({ favouriteRobot: 1, avatarId: null, bio: null });
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');
    await user.click(screen.getByRole('button', { name: 'Robot 1' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('status');

    await user.click(screen.getByRole('button', { name: 'Robot 2' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('can clear any field and saves the empty values', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockResolvedValue({ favouriteRobot: 4, avatarId: 2, bio: 'Hello' });
    vi.mocked(profileApi.saveMyProfile).mockResolvedValue(empty);
    const user = userEvent.setup();
    renderPage();
    await screen.findByDisplayValue('Hello');

    await user.click(screen.getByRole('button', { name: 'Clear robot' }));
    await user.click(screen.getByRole('button', { name: 'No avatar' }));
    await user.click(screen.getByRole('button', { name: 'Clear bio' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(profileApi.saveMyProfile).toHaveBeenCalledWith(empty);
  });

  it('refuses a bio over 200 characters and says why', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');

    await user.click(screen.getByLabelText('Bio'));
    await user.paste('a'.repeat(201));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('at most 200 characters. Yours has 201.');
    expect(screen.getByText('201 / 200')).toBeInTheDocument();
    expect(profileApi.saveMyProfile).not.toHaveBeenCalled();
  });

  it('accepts a bio of exactly 200 characters', async () => {
    vi.mocked(profileApi.saveMyProfile).mockResolvedValue({ ...empty, bio: 'a'.repeat(200) });
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');

    await user.click(screen.getByLabelText('Bio'));
    await user.paste('a'.repeat(200));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(profileApi.saveMyProfile).toHaveBeenCalledWith({ ...empty, bio: 'a'.repeat(200) });
  });

  it("shows the server's reason when a save is refused", async () => {
    vi.mocked(profileApi.saveMyProfile).mockRejectedValue(new Error('Choose one of the 6 robots.'));
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Bio');
    await user.click(screen.getByRole('button', { name: 'Robot 2' }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose one of the 6 robots.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('reports a profile that cannot be loaded', async () => {
    vi.mocked(profileApi.fetchMyProfile).mockRejectedValue(new Error('Could not load your profile. Please try again.'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your profile');
    expect(screen.queryByLabelText('Bio')).not.toBeInTheDocument();
  });

  it('goes back to the menu', async () => {
    const user = userEvent.setup();
    const onBack = renderPage();
    await waitFor(() => expect(profileApi.fetchMyProfile).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'Back to Menu' }));

    expect(onBack).toHaveBeenCalled();
  });
});
