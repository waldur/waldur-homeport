import { useQueryClient } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import { useStore } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bootstrapMicroApp, whenMicroAppBootstrapped } from './bootstrap';
import {
  createMicroAppQueryClient,
  mountMicroApp,
  portalLoginRedirect,
} from './mountMicroApp';
import { ReauthenticationCancelled } from './reauthentication/api';

vi.mock('./bootstrap', () => ({
  bootstrapMicroApp: vi.fn(),
  whenMicroAppBootstrapped: vi.fn(() => Promise.resolve()),
}));

afterEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

describe('portalLoginRedirect', () => {
  it('signs in on the portal and comes back to the same page', () => {
    const location = window.location;
    const assigned = { href: 'http://localhost/projects/p1/keys/?tab=all' };
    Object.defineProperty(window, 'location', {
      value: assigned,
      configurable: true,
    });
    portalLoginRedirect('ai-inference')();
    expect(assigned.href).toBe(
      `/login/?next=${encodeURIComponent('http://localhost/projects/p1/keys/?tab=all')}`,
    );
    Object.defineProperty(window, 'location', {
      value: location,
      configurable: true,
    });
  });
});

describe('createMicroAppQueryClient', () => {
  it("refetches the app's queries and the tables' pages after a mutation", async () => {
    const client = createMicroAppQueryClient('ai-inference');
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.resolve('done') })
      .execute(undefined);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ai-inference'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['table'] });
  });

  it('refetches only the tables when the app names no key', async () => {
    const client = createMicroAppQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.resolve('done') })
      .execute(undefined);
    expect(invalidate.mock.calls).toEqual([[{ queryKey: ['table'] }]]);
  });

  it('does not refetch on focus, and retries once', () => {
    const queries = createMicroAppQueryClient().getDefaultOptions().queries;
    const retry = queries.retry as (count: number, error: unknown) => boolean;
    expect(queries).toMatchObject({ refetchOnWindowFocus: false });
    expect(retry(0, new Error('Failed'))).toBe(true);
    expect(retry(1, new Error('Failed'))).toBe(false);
  });

  it('does not retry a query the user declined to confirm', () => {
    const queries = createMicroAppQueryClient().getDefaultOptions().queries;
    const retry = queries.retry as (count: number, error: unknown) => boolean;
    expect(retry(0, new ReauthenticationCancelled('Not confirmed.'))).toBe(
      false,
    );
  });
});

describe('mountMicroApp', () => {
  it('bootstraps, then renders the app with a query client and a store', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const App = () => {
      const client = useQueryClient();
      const store = useStore();
      return (
        <span>
          {client && store.getState().tables ? 'ready' : 'missing providers'}
        </span>
      );
    };
    act(() => {
      mountMicroApp({
        appName: 'provider-calls',
        App,
        container,
        requireSession: true,
      });
    });
    expect(screen.getByText('ready')).toBeInTheDocument();
    const config = vi.mocked(bootstrapMicroApp).mock.calls[0][0];
    expect(config.requireSession).toBe(true);
    expect(config.onSessionExpired).toBeInstanceOf(Function);
  });

  it('renders the app again once bootstrapped, so text it translated before the dictionary loaded is redone', async () => {
    let finishBootstrap: () => void = () => undefined;
    vi.mocked(whenMicroAppBootstrapped).mockReturnValueOnce(
      new Promise<undefined>((resolve) => {
        finishBootstrap = () => resolve(undefined);
      }),
    );
    // Stands in for translate(): what it returns depends on the dictionary
    // loaded when the app's body runs.
    let dictionaryLoaded = false;
    const App = () => (
      <span>
        {dictionaryLoaded ? 'Ekspertide tööruum' : 'Expert workspace'}
      </span>
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() => {
      mountMicroApp({ appName: 'expert-workspace', App, container });
    });
    expect(screen.getByText('Expert workspace')).toBeInTheDocument();
    dictionaryLoaded = true;
    finishBootstrap();
    expect(await screen.findByText('Ekspertide tööruum')).toBeInTheDocument();
  });

  it("keeps an app's own session-expired handler", () => {
    const container = document.createElement('div');
    const onSessionExpired = vi.fn();
    act(() => {
      mountMicroApp({
        appName: 'my-infrastructure',
        App: () => null,
        container,
        onSessionExpired,
      });
    });
    expect(vi.mocked(bootstrapMicroApp).mock.calls[0][0].onSessionExpired).toBe(
      onSessionExpired,
    );
  });
});
