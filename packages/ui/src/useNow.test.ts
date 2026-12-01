import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNow } from './useNow';

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ticks every second while live', () => {
    const { result } = renderHook(() => useNow({ live: true }));
    const start = result.current;
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current - start).toBe(3000);
  });

  it('stands still while not live', () => {
    const { result } = renderHook(() => useNow({ live: false }));
    const start = result.current;
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current).toBe(start);
  });

  it('ticks at the given interval', () => {
    const { result } = renderHook(() =>
      useNow({ live: true, intervalMs: 5000 }),
    );
    const start = result.current;
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current).toBe(start);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current - start).toBe(5000);
  });

  it('catches up when it turns live', () => {
    const { result, rerender } = renderHook(({ live }) => useNow({ live }), {
      initialProps: { live: false },
    });
    const start = result.current;
    act(() => vi.advanceTimersByTime(10000));
    rerender({ live: true });
    expect(result.current - start).toBe(10000);
  });
});
