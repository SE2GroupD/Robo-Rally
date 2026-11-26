import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as gameApi from '../../features/game/api/gameApi';
import { useRegisterProgressReport } from '../../features/game/hooks/useRegisterProgressReport';

vi.mock('../../features/game/api/gameApi', () => ({ reportRegisterProgress: vi.fn() }));

const report = vi.mocked(gameApi.reportRegisterProgress);

type Props = { round: number | null; filled: number; active: boolean };
const start = (initialProps: Props) =>
  renderHook((props: Props) => useRegisterProgressReport('g1', props.round, props.filled, props.active), { initialProps });

beforeEach(() => {
  report.mockReset();
  report.mockResolvedValue(undefined);
});

describe('useRegisterProgressReport', () => {
  it('reports the count for the round whenever it changes', async () => {
    const { rerender } = start({ round: 2, filled: 0, active: true });
    await waitFor(() => expect(report).toHaveBeenCalledWith('g1', 0, 2));

    rerender({ round: 2, filled: 1, active: true });
    await waitFor(() => expect(report).toHaveBeenLastCalledWith('g1', 1, 2));
    rerender({ round: 2, filled: 0, active: true });
    await waitFor(() => expect(report).toHaveBeenLastCalledWith('g1', 0, 2));
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('does not repeat the same count', async () => {
    const { rerender } = start({ round: 1, filled: 2, active: true });
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));

    rerender({ round: 1, filled: 2, active: true });

    expect(report).toHaveBeenCalledTimes(1);
  });

  it('reports again for a new round, which starts at zero', async () => {
    const { rerender } = start({ round: 1, filled: 3, active: true });
    await waitFor(() => expect(report).toHaveBeenLastCalledWith('g1', 3, 1));

    rerender({ round: 2, filled: 0, active: true });

    await waitFor(() => expect(report).toHaveBeenLastCalledWith('g1', 0, 2));
  });

  it('sends nothing while there is no round to program', () => {
    start({ round: null, filled: 3, active: true });

    expect(report).not.toHaveBeenCalled();
  });

  it('sends nothing once the program is submitted', async () => {
    const { rerender } = start({ round: 1, filled: 4, active: true });
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));

    rerender({ round: 1, filled: 5, active: false });

    expect(report).toHaveBeenCalledTimes(1);
  });

  it('sends one report at a time and only the latest count after a busy moment', async () => {
    let finishFirst: () => void = () => {};
    report.mockImplementationOnce(() => new Promise<void>((resolve) => (finishFirst = resolve)));
    const { rerender } = start({ round: 1, filled: 1, active: true });
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));

    rerender({ round: 1, filled: 2, active: true });
    rerender({ round: 1, filled: 3, active: true });
    rerender({ round: 1, filled: 4, active: true });
    expect(report).toHaveBeenCalledTimes(1);

    await act(async () => finishFirst());

    await waitFor(() => expect(report).toHaveBeenCalledTimes(2));
    expect(report).toHaveBeenLastCalledWith('g1', 4, 1);
  });

  it('goes on programming when a report fails, and reports the next change', async () => {
    report.mockRejectedValueOnce(new Error('offline'));
    const { rerender } = start({ round: 1, filled: 1, active: true });
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));

    rerender({ round: 1, filled: 2, active: true });

    await waitFor(() => expect(report).toHaveBeenLastCalledWith('g1', 2, 1));
  });
});
