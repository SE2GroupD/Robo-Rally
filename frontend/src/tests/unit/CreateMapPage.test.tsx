import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateMapPage } from '../../features/game/pages/CreateMapPage';
import { downloadCustomMapTemplate, fetchCustomMaps, uploadCustomMap } from '../../features/game/api/customMapApi';
import { defaultMapLayout } from '../fixtures/mapLayouts';

vi.mock('../../features/game/api/customMapApi', () => ({
  fetchCustomMaps: vi.fn(),
  uploadCustomMap: vi.fn(),
  deleteCustomMap: vi.fn(),
  downloadCustomMap: vi.fn(),
  downloadCustomMapTemplate: vi.fn(),
}));

describe('CreateMapPage', () => {
  beforeEach(() => {
    vi.mocked(fetchCustomMaps).mockResolvedValue([]);
    vi.mocked(downloadCustomMapTemplate).mockResolvedValue(undefined);
  });

  it('downloads the template and uploads a personal map', async () => {
    vi.mocked(uploadCustomMap).mockResolvedValue({ ...defaultMapLayout, mapId: 'custom-1', name: 'Mine' });
    render(<CreateMapPage onBack={vi.fn()} />);

    expect(await screen.findByText('0 / 5 maps saved')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Download Custom Map Template' }));
    expect(downloadCustomMapTemplate).toHaveBeenCalledOnce();
    expect(screen.getByText('Exactly one 3×10 start board.')).toBeInTheDocument();

    const file = new File(['{}'], 'mine.json', { type: 'application/json' });
    await userEvent.upload(screen.getByLabelText('Upload JSON file'), file);
    await waitFor(() => expect(uploadCustomMap).toHaveBeenCalledWith(file));
    expect(await screen.findByText('Mine')).toBeInTheDocument();
    expect(screen.getByText('1 / 5 maps saved')).toBeInTheDocument();
  });

  it('ignores aborted initial fetches under StrictMode without displaying an error', async () => {
    vi.mocked(fetchCustomMaps).mockImplementation(
      (signal) =>
        new Promise((resolve, reject) => {
          if (signal?.aborted) {
            reject(new DOMException('signal is aborted without reason', 'AbortError'));
            return;
          }
          signal?.addEventListener('abort', () => reject(new DOMException('signal is aborted without reason', 'AbortError')), {
            once: true,
          });
          queueMicrotask(() => {
            if (!signal?.aborted) resolve([]);
          });
        }),
    );

    render(
      <StrictMode>
        <CreateMapPage onBack={vi.fn()} />
      </StrictMode>,
    );

    expect(await screen.findByText('0 / 5 maps saved')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
