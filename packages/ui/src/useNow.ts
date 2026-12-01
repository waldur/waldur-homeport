import { useEffect, useLayoutEffect, useState } from 'react';

// A layout effect catches the time up before paint, so the first frame after
// `live` turns on is not drawn with the time from before the pause. On a
// server useLayoutEffect only warns, so fall back to useEffect there.
const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface UseNowOptions {
  /** Tick while true; while false the time stands still. Defaults to true. */
  live?: boolean;
  /** How often to tick, in milliseconds. Defaults to 1000. */
  intervalMs?: number;
}

/**
 * The current time in milliseconds (`Date.now()`), re-rendering every
 * `intervalMs` while `live`: for a runtime or a countdown that grows while
 * something is running. It catches up before paint when `live` turns on, so
 * a value that stood still is not shown stale, even for one frame.
 */
export function useNow({ live = true, intervalMs = 1000 }: UseNowOptions = {}) {
  const [now, setNow] = useState(() => Date.now());
  useIsomorphicLayoutEffect(() => {
    if (!live) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [live, intervalMs]);
  return now;
}
