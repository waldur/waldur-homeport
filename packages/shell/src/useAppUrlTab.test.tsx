import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppRouter } from './appRouter';
import { useAppUrlTab } from './useAppUrlTab';

const TABS = [{ key: 'overview' }, { key: 'packages' }, { key: 'events' }];

// The test setup mocks window.location, which the History API leaves
// alone: move it with each history entry, as a browser would.
const setUrl = (url: string) => {
  window.location.href = new URL(url, 'http://localhost/').href;
};

const routerAt = (url: string) => {
  setUrl(url);
  return createAppRouter({
    appName: `test-${Math.random()}`,
    base: '/dr/',
    parse: (path) => path,
  });
};

beforeEach(() => {
  vi.spyOn(window.history, 'pushState').mockImplementation((_s, _t, url) =>
    setUrl(String(url)),
  );
  vi.spyOn(window.history, 'replaceState').mockImplementation((_s, _t, url) =>
    setUrl(String(url)),
  );
});

afterEach(() => {
  setUrl('/');
  vi.restoreAllMocks();
});

describe('useAppUrlTab', () => {
  it('opens the tab the URL names, or the first one', () => {
    const named = routerAt('/dr/env/?tab=packages');
    expect(
      renderHook(() => useAppUrlTab(named, TABS, 'tab')).result.current
        .activeKey,
    ).toBe('packages');
    const unknown = routerAt('/dr/env/?tab=nope');
    expect(
      renderHook(() => useAppUrlTab(unknown, TABS, 'tab')).result.current
        .activeKey,
    ).toBe('overview');
  });

  it('writes the tab into the URL, keeping the rest, without a history entry', () => {
    const router = routerAt('/dr/env/?operation=op1#log');
    const { result } = renderHook(() => useAppUrlTab(router, TABS, 'tab'));
    act(() => result.current.handleSelect('events'));
    expect(window.history.replaceState).toHaveBeenCalledWith(
      null,
      '',
      'http://localhost/dr/env/?operation=op1&tab=events#log',
    );
    expect(window.history.pushState).not.toHaveBeenCalled();
    expect(result.current.activeKey).toBe('events');
  });

  it('adds a history entry per switch when asked', () => {
    const router = routerAt('/dr/env/');
    const { result } = renderHook(() =>
      useAppUrlTab(router, TABS, 'tab', { history: 'push' }),
    );
    act(() => result.current.handleSelect('packages'));
    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      'http://localhost/dr/env/?tab=packages',
    );
  });

  it('opens the tab Back leads to, though the route stays the same', () => {
    // The route is the path alone: only the query string changes.
    const router = routerAt('/dr/env/');
    const { result } = renderHook(() =>
      useAppUrlTab(router, TABS, 'tab', { history: 'push' }),
    );
    act(() => result.current.handleSelect('packages'));
    act(() => result.current.handleSelect('events'));
    expect(result.current.activeKey).toBe('events');
    act(() => {
      setUrl('/dr/env/?tab=packages');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.activeKey).toBe('packages');
  });

  it('ignores a key that is not one of the tabs', () => {
    const router = routerAt('/dr/env/');
    const { result } = renderHook(() => useAppUrlTab(router, TABS, 'tab'));
    act(() => result.current.handleSelect('nope'));
    expect(window.history.replaceState).not.toHaveBeenCalled();
    expect(result.current.activeKey).toBe('overview');
  });

  it('falls back to the first tab when the open one goes away', () => {
    const router = routerAt('/dr/env/?tab=events');
    const { result, rerender } = renderHook(
      ({ tabs }) => useAppUrlTab(router, tabs, 'tab'),
      { initialProps: { tabs: TABS } },
    );
    expect(result.current.activeKey).toBe('events');
    rerender({ tabs: TABS.slice(0, 2) });
    expect(result.current.activeKey).toBe('overview');
  });
});
