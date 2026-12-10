import { afterEach, describe, expect, it, vi } from 'vitest';
import { client } from 'waldur-js-client/client.gen';

import { bootstrapMicroApp } from '../bootstrap';

import { getPendingReauthentication } from './prompt';

// A micro-app's requests go through waldur-auth-core as configured by
// bootstrapMicroApp. Before it wired onReauthenticationRequired, a reveal in
// apps/ai-inference got the 401 challenge back as its error, and the user was
// never asked: "Reveal key" failed for everyone with a password or passkey.

vi.mock('waldur-runtime-config', () => ({
  fetchRuntimeConfig: () => Promise.resolve({}),
  getApiUrlFromMeta: () => 'https://api.example.org/',
}));
vi.mock('waldur-boot-splash', () => ({ saveSplashBranding: vi.fn() }));

const REVEAL_PATH = '/api/marketplace-resource-api-keys/k1/reveal/';

const challenge = () =>
  new Response(
    JSON.stringify({
      detail: 'Confirm your identity to make this change.',
      code: 'reauthentication_required',
      action: 'reveal_api_key',
      methods: ['password'],
      reuse_seconds: 600,
    }),
    { status: 401, headers: { 'Content-Type': 'application/json' } },
  );

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('a micro-app and the step-up challenge', () => {
  it('asks "Confirm it\'s you" and sends the reveal again with the grant', async () => {
    localStorage.setItem('waldur/auth/token', 'local-key');
    void bootstrapMicroApp();
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(challenge())
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ api_key: 'sk-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    // As RevealKeyDialog sends it, through the generated client.
    const result = client.post({ url: REVEAL_PATH });

    await vi.waitFor(() => expect(getPendingReauthentication()).not.toBeNull());
    const pending = getPendingReauthentication()!;
    expect(pending.challenge.action).toBe('reveal_api_key');
    pending.confirm('the-grant');

    expect((await result).data).toEqual({ api_key: 'sk-1' });
    const retry = fetch.mock.calls[1][0] as Request;
    expect(retry.headers.get('X-Reauthentication-Grant')).toBe('the-grant');
    fetch.mockRestore();
  });
});
