import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { client } from 'waldur-js-client/client.gen';

import { clearAuthTokens } from './authService';
import { handleUnauthorizedResponse, resetAuthSessionTracking } from './client';
import { AuthCoreConfig, configureAuthCore } from './config';
import {
  forgetAllGrants,
  forgetGrant,
  getKeptGrant,
  keepGrant,
} from './keptGrants';
import {
  handleReauthenticationChallenge,
  readReauthenticationChallenge,
} from './reauthentication';

const makeStorage = (initial: string | null = null) => {
  let value = initial;
  return {
    get: () => value,
    set: (v: string) => {
      value = v;
    },
    remove: () => {
      value = null;
    },
  };
};

const API = 'http://localhost:8080/';
const USER_URL = `${API}api/users/u1/`;

const onSessionExpired = vi.fn();
const onReauthenticationRequired = vi.fn();

const configure = (
  overrides: Partial<AuthCoreConfig> = {},
  configureWith = configureAuthCore,
) =>
  configureWith({
    storage: {
      token: makeStorage('local-key'),
      method: makeStorage('local'),
      impersonation: makeStorage(),
      language: makeStorage(),
    },
    getApiEndpoint: () => API,
    isConfigLoaded: () => true,
    isOidcAccessTokenEnabled: () => false,
    onSessionExpired,
    onReauthenticationRequired,
    ...overrides,
  });

const CHALLENGE = {
  detail: 'Confirm your identity to make this change.',
  code: 'reauthentication_required',
  action: 'token_lifetime',
  methods: ['password', 'passkey'],
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const challengeResponse = (body: object = CHALLENGE) => jsonResponse(401, body);

// The request as the generated client hands it to a response interceptor:
// already sent, so its body stream is used up, with the serialized body in
// the options beside it.
const sentPatch = (headers: Record<string, string> = {}) => {
  const serializedBody = JSON.stringify({ token_lifetime: 3600 });
  const request = new Request(USER_URL, {
    method: 'PATCH',
    headers: {
      Authorization: 'Token local-key',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: serializedBody,
  });
  return {
    request,
    opts: {
      body: { token_lifetime: 3600 },
      bodySerializer: JSON.stringify,
      serializedBody,
    },
  };
};

beforeEach(() => {
  onSessionExpired.mockReset();
  onReauthenticationRequired.mockReset();
  resetAuthSessionTracking();
  forgetAllGrants();
  configure();
});

describe('readReauthenticationChallenge', () => {
  it('reads the challenge from a 401 whose body says so', async () => {
    const response = challengeResponse();
    expect(await readReauthenticationChallenge(response)).toEqual({
      action: 'token_lifetime',
      methods: ['password', 'passkey'],
      detail: 'Confirm your identity to make this change.',
      reuseSeconds: 0,
    });
    // From a clone: the caller still reads the body.
    expect(await response.json()).toEqual(CHALLENGE);
  });

  it('does not take any other 401 for one', async () => {
    expect(
      await readReauthenticationChallenge(
        jsonResponse(401, { detail: 'Invalid token.' }),
      ),
    ).toBeNull();
    expect(
      await readReauthenticationChallenge(
        new Response('<html>Unauthorized</html>', { status: 401 }),
      ),
    ).toBeNull();
  });

  it('leaves the body of other statuses unread', async () => {
    const response = jsonResponse(400, CHALLENGE);
    expect(await readReauthenticationChallenge(response)).toBeNull();
    expect(response.bodyUsed).toBe(false);
  });
});

describe('handleReauthenticationChallenge', () => {
  it('sends the request again with the grant the user obtained', async () => {
    onReauthenticationRequired.mockResolvedValue('the-grant');
    const retried = jsonResponse(200, { uuid: 'u1' });
    const fetch = vi.fn().mockResolvedValue(retried);
    const { request, opts } = sentPatch();

    const result = await handleReauthenticationChallenge(
      challengeResponse(),
      request,
      { ...opts, fetch },
    );

    expect(onReauthenticationRequired).toHaveBeenCalledWith({
      action: 'token_lifetime',
      methods: ['password', 'passkey'],
      detail: 'Confirm your identity to make this change.',
      reuseSeconds: 0,
    });
    expect(result).toBe(retried);
    expect(fetch).toHaveBeenCalledTimes(1);
    const retry: Request = fetch.mock.calls[0][0];
    expect(retry.url).toBe(USER_URL);
    expect(retry.method).toBe('PATCH');
    expect(retry.headers.get('X-Reauthentication-Grant')).toBe('the-grant');
    expect(retry.headers.get('Authorization')).toBe('Token local-key');
    expect(await retry.json()).toEqual({ token_lifetime: 3600 });
  });

  it('fails the request with the host’s reason when the user cancels', async () => {
    const reason = { code: 'reauthentication_cancelled', message: 'No.' };
    onReauthenticationRequired.mockRejectedValue(reason);
    const fetch = vi.fn();
    const { request, opts } = sentPatch();

    await expect(
      handleReauthenticationChallenge(challengeResponse(), request, {
        ...opts,
        fetch,
      }),
    ).rejects.toBe(reason);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not ask again for a request that already carried a grant', async () => {
    const fetch = vi.fn();
    const { request, opts } = sentPatch({
      'X-Reauthentication-Grant': 'spent',
    });
    const response = challengeResponse();

    const result = await handleReauthenticationChallenge(response, request, {
      ...opts,
      fetch,
    });

    expect(result).toBe(response);
    expect(onReauthenticationRequired).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes other responses through untouched', async () => {
    const { request, opts } = sentPatch();
    const expired = jsonResponse(401, { detail: 'Invalid token.' });
    const ok = jsonResponse(200, {});

    expect(await handleReauthenticationChallenge(expired, request, opts)).toBe(
      expired,
    );
    expect(await handleReauthenticationChallenge(ok, request, opts)).toBe(ok);
    expect(onReauthenticationRequired).not.toHaveBeenCalled();
    expect(ok.bodyUsed).toBe(false);
  });

  it('hands the challenge to the caller when the host cannot ask', async () => {
    configure({ onReauthenticationRequired: undefined });
    const { request, opts } = sentPatch();
    const response = challengeResponse();

    expect(await handleReauthenticationChallenge(response, request, opts)).toBe(
      response,
    );
  });

  it('lets fetch write the header of a multipart body', async () => {
    onReauthenticationRequired.mockResolvedValue('the-grant');
    const fetch = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    const form = new FormData();
    form.append('email', 'new@example.com');
    const request = new Request(USER_URL, {
      method: 'PATCH',
      headers: {
        Authorization: 'Token local-key',
        'Content-Type': 'multipart/form-data; boundary=old',
      },
      body: form,
    });

    await handleReauthenticationChallenge(challengeResponse(), request, {
      body: { email: 'new@example.com' },
      bodySerializer: () => form,
      serializedBody: form,
      fetch,
    });

    const retry: Request = fetch.mock.calls[0][0];
    expect(retry.headers.get('Content-Type')).not.toContain('boundary=old');
    expect((await retry.formData()).get('email')).toBe('new@example.com');
  });
});

describe('handleReauthenticationChallenge — a grant the API lets be reused', () => {
  const REVEAL_CHALLENGE = {
    ...CHALLENGE,
    action: 'reveal_api_key',
    reuse_seconds: 600,
  };
  const reveal = () => challengeResponse(REVEAL_CHALLENGE);
  const revealed = () => jsonResponse(200, { api_key: 'sk-1' });
  const grantSent = (fetch) =>
    fetch.mock.calls.map(([request]) =>
      request.headers.get('X-Reauthentication-Grant'),
    );

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('is kept, and sent the next time without asking', async () => {
    onReauthenticationRequired.mockResolvedValue('reveal-grant');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));

    for (let i = 0; i < 2; i++) {
      const { request, opts } = sentPatch();
      const result = await handleReauthenticationChallenge(reveal(), request, {
        ...opts,
        fetch,
      });
      expect(result.status).toBe(200);
    }

    expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
    expect(grantSent(fetch)).toEqual(['reveal-grant', 'reveal-grant']);
  });

  it('survives a reload of the page in the same tab', async () => {
    onReauthenticationRequired.mockResolvedValue('reveal-grant');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));
    const first = sentPatch();
    await handleReauthenticationChallenge(reveal(), first.request, {
      ...first.opts,
      fetch,
    });

    // A reload: every module starts again, and the page configures it anew.
    vi.resetModules();
    configure({}, (await import('./config')).configureAuthCore);
    const reloaded = await import('./reauthentication');
    const again = sentPatch();
    await reloaded.handleReauthenticationChallenge(reveal(), again.request, {
      ...again.opts,
      fetch,
    });

    expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
    expect(grantSent(fetch)).toEqual(['reveal-grant', 'reveal-grant']);
  });

  it('is not kept when the challenge says the grant is single-use', async () => {
    onReauthenticationRequired.mockResolvedValue('one-off');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));

    for (let i = 0; i < 2; i++) {
      const { request, opts } = sentPatch();
      await handleReauthenticationChallenge(challengeResponse(), request, {
        ...opts,
        fetch,
      });
    }

    expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
  });

  it('is not kept when the request it was for failed', async () => {
    // The API leaves a grant unused when the change fails, so its window has
    // not started.
    onReauthenticationRequired.mockResolvedValue('unused');
    const fetch = vi.fn().mockResolvedValueOnce(jsonResponse(409, {}));
    const { request, opts } = sentPatch();
    await handleReauthenticationChallenge(reveal(), request, {
      ...opts,
      fetch,
    });

    fetch.mockImplementation(() => Promise.resolve(revealed()));
    const again = sentPatch();
    await handleReauthenticationChallenge(reveal(), again.request, {
      ...again.opts,
      fetch,
    });

    expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
  });

  it('runs out when the window the challenge named has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T09:00:00Z'));
    onReauthenticationRequired.mockResolvedValue('reveal-grant');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));
    const first = sentPatch();
    await handleReauthenticationChallenge(reveal(), first.request, {
      ...first.opts,
      fetch,
    });

    vi.setSystemTime(new Date('2026-11-30T09:10:01Z'));
    const later = sentPatch();
    await handleReauthenticationChallenge(reveal(), later.request, {
      ...later.opts,
      fetch,
    });

    // Not sent once more past its window: that would only be refused.
    expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('is dropped, and the user asked, when the API no longer takes it', async () => {
    onReauthenticationRequired
      .mockResolvedValueOnce('old-grant')
      .mockResolvedValueOnce('new-grant');
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(revealed())
      .mockResolvedValueOnce(reveal())
      .mockResolvedValueOnce(revealed());
    const first = sentPatch();
    await handleReauthenticationChallenge(reveal(), first.request, {
      ...first.opts,
      fetch,
    });

    const again = sentPatch();
    const result = await handleReauthenticationChallenge(
      reveal(),
      again.request,
      { ...again.opts, fetch },
    );

    expect(result.status).toBe(200);
    expect(grantSent(fetch)).toEqual(['old-grant', 'old-grant', 'new-grant']);
  });

  it('is not used by another session', async () => {
    onReauthenticationRequired.mockResolvedValue('reveal-grant');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));
    const first = sentPatch();
    await handleReauthenticationChallenge(reveal(), first.request, {
      ...first.opts,
      fetch,
    });

    configure({
      storage: {
        token: makeStorage('other-key'),
        method: makeStorage('local'),
        impersonation: makeStorage(),
        language: makeStorage(),
      },
    });
    const other = sentPatch({ Authorization: 'Token other-key' });
    await handleReauthenticationChallenge(reveal(), other.request, {
      ...other.opts,
      fetch,
    });

    expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
  });

  it('is forgotten when the user signs out', async () => {
    onReauthenticationRequired.mockResolvedValue('reveal-grant');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));
    const first = sentPatch();
    await handleReauthenticationChallenge(reveal(), first.request, {
      ...first.opts,
      fetch,
    });

    clearAuthTokens();

    expect(sessionStorage.getItem('waldur/reauthentication-grants')).toBeNull();
  });

  it('is not forgotten for an older grant the API refused', () => {
    // Another request kept a new grant while this one's old grant was refused.
    keepGrant('reveal_api_key', 'new-grant', Date.now() + 60_000, 'Token k');
    forgetGrant('reveal_api_key', 'old-grant');

    expect(getKeptGrant('reveal_api_key', 'Token k')).toBe('new-grant');
  });

  it('keeps only the grant, never what it revealed', async () => {
    onReauthenticationRequired.mockResolvedValue('reveal-grant');
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(revealed()));
    const { request, opts } = sentPatch();
    await handleReauthenticationChallenge(reveal(), request, {
      ...opts,
      fetch,
    });

    const stored = sessionStorage.getItem('waldur/reauthentication-grants');
    expect(stored).toContain('reveal-grant');
    expect(stored).not.toContain('sk-1');
    expect(stored).not.toContain('local-key');
  });

  // Two reveals challenged at the same moment: the playground opening while
  // the user clicks the eye icon, say.
  describe('asked for while the user is already being asked', () => {
    const deferred = <T>() => {
      let resolve!: (value: T) => void;
      let reject!: (reason: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
    const challengeBoth = (fetch, challenge = reveal) =>
      [sentPatch(), sentPatch()].map(({ request, opts }) =>
        handleReauthenticationChallenge(challenge(), request, {
          ...opts,
          fetch,
        }),
      );
    // Lets every pending promise callback run.
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    it('waits for that answer and uses the grant it kept', async () => {
      const answer = deferred<string>();
      onReauthenticationRequired.mockReturnValue(answer.promise);
      const fetch = vi
        .fn()
        .mockImplementation(() => Promise.resolve(revealed()));

      const requests = challengeBoth(fetch);
      await settle();
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      answer.resolve('reveal-grant');
      const results = await Promise.all(requests);

      expect(results.map((result) => result.status)).toEqual([200, 200]);
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      expect(grantSent(fetch)).toEqual(['reveal-grant', 'reveal-grant']);
    });

    it('fails with the same reason when the user cancels', async () => {
      const answer = deferred<string>();
      onReauthenticationRequired.mockReturnValue(answer.promise);
      const fetch = vi.fn();
      const cancelled = new Error('cancelled');

      const requests = challengeBoth(fetch);
      await settle();
      answer.reject(cancelled);
      const results = await Promise.allSettled(requests);

      expect(results).toEqual([
        { status: 'rejected', reason: cancelled },
        { status: 'rejected', reason: cancelled },
      ]);
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('asks for itself once the answer turns out not to be kept', async () => {
      // The first reveal fails, so the API never started the grant's window.
      const first = deferred<string>();
      onReauthenticationRequired
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce('second-grant');
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(409, {}))
        .mockResolvedValueOnce(revealed());

      const requests = challengeBoth(fetch);
      await settle();
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      first.resolve('first-grant');
      const results = await Promise.all(requests);

      expect(results.map((result) => result.status)).toEqual([409, 200]);
      expect(grantSent(fetch)).toEqual(['first-grant', 'second-grant']);
    });

    it('asks again for another action', async () => {
      const answer = deferred<string>();
      onReauthenticationRequired
        .mockReturnValueOnce(answer.promise)
        .mockResolvedValueOnce('password-grant');
      const fetch = vi
        .fn()
        .mockImplementation(() => Promise.resolve(revealed()));
      const other = () =>
        challengeResponse({
          ...REVEAL_CHALLENGE,
          action: 'reveal_initial_password',
        });

      const key = sentPatch();
      const password = sentPatch();
      const requests = [
        handleReauthenticationChallenge(reveal(), key.request, {
          ...key.opts,
          fetch,
        }),
        handleReauthenticationChallenge(other(), password.request, {
          ...password.opts,
          fetch,
        }),
      ];
      await settle();
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
      answer.resolve('key-grant');
      await Promise.all(requests);

      expect(grantSent(fetch).sort()).toEqual(['key-grant', 'password-grant']);
    });

    it('neither asks nor sends once the session has ended meanwhile', async () => {
      const answer = deferred<string>();
      onReauthenticationRequired.mockReturnValue(answer.promise);
      const firstRetry = deferred<Response>();
      const fetch = vi.fn().mockReturnValueOnce(firstRetry.promise);

      const [first, waiting] = challengeBoth(fetch);
      answer.resolve('reveal-grant');
      await settle();
      // The user signs out while the first reveal's retry is out.
      clearAuthTokens();
      configure({
        storage: {
          token: makeStorage(null),
          method: makeStorage(null),
          impersonation: makeStorage(),
          language: makeStorage(),
        },
      });
      firstRetry.resolve(revealed());
      await first;
      const result = await waiting;

      expect(result.status).toBe(401);
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(
        sessionStorage.getItem('waldur/reauthentication-grants'),
      ).toBeNull();
    });

    it('neither keeps nor uses the grant after signing out and in again', async () => {
      // Every sign-in of one user returns the same token: the header alone
      // cannot tell the next session from this one.
      const answer = deferred<string>();
      onReauthenticationRequired
        .mockReturnValueOnce(answer.promise)
        .mockResolvedValueOnce('new-session-grant');
      const firstRetry = deferred<Response>();
      const fetch = vi
        .fn()
        .mockReturnValueOnce(firstRetry.promise)
        .mockImplementation(() => Promise.resolve(revealed()));

      const [first, waiting] = challengeBoth(fetch);
      answer.resolve('reveal-grant');
      await settle();
      clearAuthTokens();
      configure();
      firstRetry.resolve(revealed());
      await first;
      const result = await waiting;

      expect(result.status).toBe(401);
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      expect(grantSent(fetch)).toEqual(['reveal-grant']);
      expect(
        sessionStorage.getItem('waldur/reauthentication-grants'),
      ).toBeNull();
    });

    it('asks for itself when the API no longer takes the kept grant', async () => {
      const answer = deferred<string>();
      onReauthenticationRequired
        .mockReturnValueOnce(answer.promise)
        .mockResolvedValueOnce('second-grant');
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(revealed())
        // The kept grant, refused: its window ended early.
        .mockResolvedValueOnce(reveal())
        .mockResolvedValueOnce(revealed());

      const requests = challengeBoth(fetch);
      await settle();
      answer.resolve('reveal-grant');
      const results = await Promise.all(requests);

      expect(results.map((result) => result.status)).toEqual([200, 200]);
      expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
      expect(grantSent(fetch)).toEqual([
        'reveal-grant',
        'reveal-grant',
        'second-grant',
      ]);
    });

    it('asks each request for its own grant when grants are single-use', async () => {
      onReauthenticationRequired
        .mockResolvedValueOnce('one-off-1')
        .mockResolvedValueOnce('one-off-2');
      const fetch = vi
        .fn()
        .mockImplementation(() => Promise.resolve(revealed()));

      await Promise.all(challengeBoth(fetch, () => challengeResponse()));

      expect(onReauthenticationRequired).toHaveBeenCalledTimes(2);
      expect(grantSent(fetch)).toEqual(['one-off-1', 'one-off-2']);
    });
  });
});

describe('handleReauthenticationChallenge — what it answers', () => {
  it('leaves a challenge from the endpoints that issue grants alone', async () => {
    const request = new Request(`${API}api/reauthentication/password/`, {
      method: 'POST',
    });
    const response = challengeResponse();

    expect(await handleReauthenticationChallenge(response, request, {})).toBe(
      response,
    );
    expect(onReauthenticationRequired).not.toHaveBeenCalled();
  });

  it('leaves a challenge from anything but the configured API alone', async () => {
    const request = new Request('https://elsewhere.example.com/api/users/u1/', {
      method: 'PATCH',
    });
    const response = challengeResponse();

    expect(await handleReauthenticationChallenge(response, request, {})).toBe(
      response,
    );
    expect(onReauthenticationRequired).not.toHaveBeenCalled();
  });

  it('leaves a challenge alone once the session that sent it has ended', async () => {
    // Sent as `Token local-key`; meanwhile the user signed out, or another
    // account signed in. Asking now would prompt over the login page, or
    // the wrong person.
    const { request, opts } = sentPatch();
    for (const token of [null, 'next-account-key']) {
      configure({
        storage: {
          token: makeStorage(token),
          method: makeStorage('local'),
          impersonation: makeStorage(),
          language: makeStorage(),
        },
      });
      const response = challengeResponse();

      expect(
        await handleReauthenticationChallenge(response, request, opts),
      ).toBe(response);
    }
    expect(onReauthenticationRequired).not.toHaveBeenCalled();
  });

  it('answers on any page when the API URL is empty', async () => {
    // An empty endpoint is the site root, not the page the user is on.
    configure({ getApiEndpoint: () => '' });
    // The location mock (test/setupTests) lets assign() move the page.
    window.location.assign('/profile/api-key/');
    expect(location.pathname).toBe('/profile/api-key/');
    try {
      onReauthenticationRequired.mockResolvedValue('the-grant');
      const fetch = vi.fn().mockResolvedValue(jsonResponse(200, {}));
      const request = new Request(`${location.origin}/api/users/u1/`, {
        method: 'PATCH',
        headers: { Authorization: 'Token local-key' },
        body: '{}',
      });

      await handleReauthenticationChallenge(challengeResponse(), request, {
        body: {},
        bodySerializer: JSON.stringify,
        serializedBody: '{}',
        fetch,
      });

      expect(onReauthenticationRequired).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      window.location.assign('/');
    }
  });

  it('fails with fetch’s own error when the retry cannot be sent', async () => {
    onReauthenticationRequired.mockResolvedValue('the-grant');
    const blocked = new TypeError('Failed to fetch');
    const fetch = vi.fn().mockRejectedValue(blocked);
    const { request, opts } = sentPatch();

    await expect(
      handleReauthenticationChallenge(challengeResponse(), request, {
        ...opts,
        fetch,
      }),
    ).rejects.toBe(blocked);
  });
});

describe('the API client and the step-up challenge', () => {
  // Through the generated client and every interceptor client.ts registers:
  // the error a caller gets is the one that happened, not the first 401.
  const patch = (fetch) =>
    client.patch({
      baseUrl: 'http://localhost:8080',
      url: '/api/users/u1/',
      body: { token_lifetime: 3600 },
      headers: { 'Content-Type': 'application/json' },
      throwOnError: true,
      fetch,
    });

  it('hands the caller the retry’s answer', async () => {
    onReauthenticationRequired.mockResolvedValue('the-grant');
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(challengeResponse())
      .mockResolvedValueOnce(jsonResponse(200, { uuid: 'u1' }));

    const { data } = await patch(fetch);

    expect(data).toEqual({ uuid: 'u1' });
    expect(fetch.mock.calls[1][0].headers.get('X-Reauthentication-Grant')).toBe(
      'the-grant',
    );
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('does not pass a failed retry off as the 401', async () => {
    onReauthenticationRequired.mockResolvedValue('the-grant');
    const blocked = new TypeError('Failed to fetch');
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(challengeResponse())
      .mockRejectedValueOnce(blocked);

    const error = await patch(fetch).catch((e) => e);

    expect(error).toBe(blocked);
    expect(error.status).toBeUndefined();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('fails with the host’s reason, untouched, when the user cancels', async () => {
    const reason = new Error('Nothing was changed.');
    onReauthenticationRequired.mockRejectedValue(reason);
    const fetch = vi.fn().mockResolvedValueOnce(challengeResponse());

    const error = await patch(fetch).catch((e) => e);

    expect(error).toBe(reason);
    expect(error.status).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });
});

describe('handleUnauthorizedResponse and the step-up challenge', () => {
  it('does not sign the user out on a challenge', async () => {
    await handleUnauthorizedResponse(challengeResponse());
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('still signs the user out when the session has expired', async () => {
    await handleUnauthorizedResponse(
      jsonResponse(401, { detail: 'Invalid token.' }),
    );
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });
});
