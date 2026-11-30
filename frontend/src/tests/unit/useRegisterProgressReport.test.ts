import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { saveProgramDraft } from '../../features/game/api/gameApi';
import { useRegisterProgressReport } from '../../features/game/hooks/useRegisterProgressReport';
import type { CardType } from '../../features/game/types/CardType';

vi.mock('../../features/game/api/gameApi', () => ({ saveProgramDraft: vi.fn() }));
const save = vi.mocked(saveProgramDraft);
const empty = [null, null, null, null, null] as (CardType | null)[];
const first = ['MOVE_1', null, null, null, null] as (CardType | null)[];
const moved = [null, 'MOVE_1', null, null, null] as (CardType | null)[];

beforeEach(() => {
  save.mockReset();
  save.mockResolvedValue(undefined);
});

it('saves changes even when the number of selected cards is unchanged', async () => {
  const { rerender } = renderHook(({ registers }) => useRegisterProgressReport('g1', 1, registers, true), {
    initialProps: { registers: first },
  });
  await waitFor(() => expect(save).toHaveBeenLastCalledWith('g1', first, 1));
  rerender({ registers: moved });
  await waitFor(() => expect(save).toHaveBeenLastCalledWith('g1', moved, 1));
});

it('serializes saves and sends the latest draft after a slow request', async () => {
  let finish = () => {};
  save.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const { rerender } = renderHook(({ registers }) => useRegisterProgressReport('g1', 1, registers, true), {
    initialProps: { registers: empty },
  });
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  rerender({ registers: first });
  rerender({ registers: moved });
  await act(async () => finish());
  await waitFor(() => expect(save).toHaveBeenLastCalledWith('g1', moved, 1));
  expect(save).toHaveBeenCalledTimes(2);
});

it('does not save when programming is inactive', () => {
  renderHook(() => useRegisterProgressReport('g1', 1, first, false));
  expect(save).not.toHaveBeenCalled();
});

it('retries a draft after a temporary network failure', async () => {
  save.mockRejectedValueOnce(new Error('offline'));
  renderHook(() => useRegisterProgressReport('g1', 1, first, true));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2), { timeout: 2000 });
  expect(save).toHaveBeenLastCalledWith('g1', first, 1);
});
