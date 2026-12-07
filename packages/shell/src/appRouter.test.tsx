import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppRouter } from './appRouter';

const parse = (path: string, search: URLSearchParams) => ({
  page: path.split('/').filter(Boolean)[0] ?? 'home',
  tab: search.get('tab'),
});

const routerAt = (url: string, ownsPath?: (path: string) => boolean) => {
  window.history.replaceState(null, '', url);
  return createAppRouter({
    appName: `test-${Math.random()}`,
    base: '/calls/',
    parse,
    ownsPath,
  });
};

// The test setup mocks window.location, which the History API leaves
// alone: move it with each history entry, as a browser would.
const setUrl = (url: string) => {
  window.location.href = new URL(url, 'http://localhost/').href;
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

describe('createAppRouter', () => {
  it('reads the path under the base and the query', () => {
    const router = routerAt('/calls/awards/?tab=mine');
    expect(router.getRoute()).toEqual({ page: 'awards', tab: 'mine' });
  });

  it('builds a page URL with the query values that are set', () => {
    const router = routerAt('/calls/');
    expect(router.href('proposals/p1/')).toBe('/calls/proposals/p1/');
    expect(router.href('/proposals/p1/')).toBe('/calls/proposals/p1/');
    expect(
      router.href('', {
        provider: 'pr1',
        tab: undefined,
        operation: null,
        q: '',
        page: 2,
      }),
    ).toBe('/calls/?provider=pr1&page=2');
    expect(router.href('search/', { q: 'a&b c' })).toBe(
      '/calls/search/?q=a%26b+c',
    );
  });

  it('reads a path outside the base as the root', () => {
    expect(routerAt('/elsewhere/awards/').getRoute()).toEqual({
      page: 'home',
      tab: null,
    });
  });

  it('re-renders on navigate, replace and the browser going back', () => {
    const router = routerAt('/calls/');
    const Page = () => <span>{router.useRoute().page}</span>;
    render(<Page />);
    expect(screen.getByText('home')).toBeInTheDocument();

    act(() => router.navigate('/calls/awards/'));
    expect(screen.getByText('awards')).toBeInTheDocument();

    act(() => router.replace('/calls/demand/'));
    expect(screen.getByText('demand')).toBeInTheDocument();

    act(() => {
      window.history.replaceState(null, '', '/calls/inbox/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('inbox')).toBeInTheDocument();
  });

  it('knows its own pages from the portal’s', () => {
    const router = routerAt('/calls/', (path) => !path || path === 'awards/');
    expect(router.isAppHref('/calls/awards/')).toBe(true);
    expect(router.isAppHref('/calls/')).toBe(true);
    expect(router.isAppHref('/calls/other/')).toBe(false);
    expect(router.isAppHref('/projects/')).toBe(false);
    expect(router.isAppHref('https://elsewhere.example.org/calls/')).toBe(
      false,
    );
  });

  it('follows an app link client-side, unless it opens a new tab or downloads', async () => {
    const router = routerAt('/calls/');
    render(router.renderLink('/calls/awards/'));
    const link = screen.getByRole('link');
    const user = userEvent.setup();

    await user.keyboard('{Control>}');
    await user.click(link);
    await user.keyboard('{/Control}');
    await user.keyboard('{Alt>}');
    await user.click(link);
    await user.keyboard('{/Alt}');
    expect(window.history.pushState).not.toHaveBeenCalled();

    await user.click(link);
    expect(window.history.pushState).toHaveBeenCalledTimes(1);
    expect(router.getRoute().page).toBe('awards');
  });

  it('leaves a portal link to the browser', async () => {
    const router = routerAt('/calls/');
    render(router.renderLink('/projects/'));
    await userEvent.setup().click(screen.getByRole('link'));
    expect(window.history.pushState).not.toHaveBeenCalled();
  });
});
