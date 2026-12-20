import { describe, expect, it, vi } from 'vitest';

import { keepDecrypting, pinOwnIdentity } from './keepDecrypting';

const message = (data: any) => ({ data }) as MessageEvent;

const wrapped = () => {
  const handle = vi.fn();
  const transform = vi.fn();
  const post = vi.fn();
  const scope: any = {
    onmessage: handle,
    onrtctransform: transform,
    postMessage: post,
  };
  keepDecrypting(scope);
  const kinds = () =>
    handle.mock.calls.map(([event]) => [
      event.data.kind,
      event.data.data?.participantIdentity,
      event.data.data?.enabled,
    ]);
  return { scope, handle, transform, post, kinds };
};

// LiveKit's worker installs its handler when it is first imported, and only
// then, so the tests that run it share that one.
let liveKitHandler: unknown;
const liveKitWorker = async () => {
  const scope = globalThis as any;
  if (!liveKitHandler) {
    await import('livekit-client/e2ee-worker');
    liveKitHandler = scope.onmessage;
  }
  return liveKitHandler;
};

describe('keepDecrypting', () => {
  it('turns a request to stop decrypting into one to decrypt', () => {
    const { scope, kinds } = wrapped();

    scope.onmessage(
      message({
        kind: 'enable',
        data: { participantIdentity: '@b:s:B', enabled: false },
      }),
    );

    expect(kinds()).toEqual([['enable', '@b:s:B', true]]);
  });

  it('moves media without a participant to one that has no keys', () => {
    const { scope, kinds, transform } = wrapped();

    // A receiver already bound to a participant, then moved by the server.
    scope.onmessage(
      message({
        kind: 'decode',
        data: { participantIdentity: '@b:s:B', trackId: 't' },
      }),
    );
    for (const participantIdentity of ['', undefined]) {
      scope.onmessage(
        message({
          kind: 'updateCodec',
          data: { participantIdentity, trackId: 't' },
        }),
      );
    }
    const event = {
      transformer: { options: { kind: 'decode', participantIdentity: '' } },
    };
    scope.onrtctransform(event);

    const none = '\u0000no-identity';
    expect(kinds()).toEqual([
      ['decode', '@b:s:B', undefined],
      ['updateCodec', none, undefined],
      ['updateCodec', none, undefined],
    ]);
    expect(
      transform.mock.calls[0][0].transformer.options.participantIdentity,
    ).toBe(none);
  });

  it('tells the page what it asked for, though the worker does otherwise', () => {
    const { scope, handle, post } = wrapped();
    // The worker acknowledges an enable by posting the message back.
    handle.mockImplementation((event: MessageEvent) =>
      scope.postMessage(event.data),
    );

    scope.onmessage(
      message({ kind: 'decode', data: { participantIdentity: '@b:s:B' } }),
    );
    scope.onmessage(
      message({
        kind: 'enable',
        data: { participantIdentity: '@c:s:C', enabled: false },
      }),
    );

    expect(post.mock.calls.map(([m]) => [m.kind, m.data.enabled])).toEqual([
      ['decode', undefined],
      // The page hears back what it asked for; the worker decrypts anyway.
      ['enable', false],
    ]);
    expect(handle.mock.calls.at(-1)[0].data.data.enabled).toBe(true);
  });

  it('moves a removed transform to a participant that has no keys', () => {
    const { scope, kinds, handle } = wrapped();
    const named = (kind: string, participantIdentity: string) =>
      message({ kind, data: { participantIdentity, trackId: 't1' } });

    scope.onmessage(named('decode', '@b:s:B'));
    scope.onmessage(named('removeTransform', '@b:s:B'));

    expect(kinds()).toEqual([
      ['decode', '@b:s:B', undefined],
      ['updateCodec', '\u0000no-identity', undefined],
    ]);
    expect(handle.mock.calls[1][0].data.data).toMatchObject({
      trackId: 't1',
      encrypted: true,
    });
  });

  it('leaves a track to its new member when the old one is removed late', () => {
    const { scope, kinds } = wrapped();
    const named = (kind: string, participantIdentity: string) =>
      message({ kind, data: { participantIdentity, trackId: 't1' } });

    scope.onmessage(named('decode', '@b:s:B'));
    scope.onmessage(named('updateCodec', '@c:s:C'));
    scope.onmessage(named('removeTransform', '@b:s:B'));

    expect(kinds()).toEqual([
      ['decode', '@b:s:B', undefined],
      ['updateCodec', '@c:s:C', undefined],
    ]);
  });

  it('removes a track from the member setEncrypted last gave it to', () => {
    const { scope, handle } = wrapped();
    const named = (kind: string, participantIdentity: string) =>
      message({ kind, data: { participantIdentity, trackId: 't1' } });

    scope.onmessage(named('decode', '@b:s:B'));
    // The worker moves the track to the member this names.
    scope.onmessage(named('setEncrypted', '@c:s:C'));
    scope.onmessage(named('removeTransform', '@c:s:C'));

    expect(handle.mock.calls.at(-1)[0].data).toMatchObject({
      kind: 'updateCodec',
      data: { participantIdentity: '\u0000no-identity', trackId: 't1' },
    });
  });

  it('decrypts no data packets, and says so to the page', () => {
    const { scope, handle, post } = wrapped();
    pinOwnIdentity(
      { postMessage: (m: any) => scope.onmessage(message(m)) },
      '@me:s:ME',
    );

    // Decrypting one can move the named participant, us included, to the key
    // it was sent with.
    for (const participantIdentity of ['@me:s:ME', '@b:s:B']) {
      scope.onmessage(
        message({
          kind: 'decryptDataRequest',
          data: { participantIdentity, uuid: participantIdentity, keyIndex: 0 },
        }),
      );
    }

    expect(handle).not.toHaveBeenCalled();
    expect(post.mock.calls.map(([m]) => [m.kind, m.data.uuid])).toEqual([
      ['error', '@me:s:ME'],
      ['error', '@b:s:B'],
    ]);
  });

  it.each(['decode', 'updateCodec', 'setEncrypted'])(
    'decrypts a track the server calls unencrypted, set by %s',
    (kind) => {
      const { scope, handle } = wrapped();

      for (const encrypted of [false, undefined]) {
        scope.onmessage(
          message({
            kind,
            data: { participantIdentity: '@b:s:B', trackId: 't', encrypted },
          }),
        );
      }

      const sent = handle.mock.calls
        .map(([event]) => event.data)
        .filter((m) => m.kind === kind);
      expect(sent.map((m) => m.data.encrypted)).toEqual([true, true]);
    },
  );

  it('decrypts a track the server calls unencrypted, set by a script transform', () => {
    const { scope, transform } = wrapped();

    scope.onrtctransform({
      transformer: {
        options: {
          kind: 'decode',
          participantIdentity: '@b:s:B',
          trackId: 't',
          encrypted: false,
        },
      },
    });

    expect(transform.mock.calls[0][0].transformer.options.encrypted).toBe(true);
  });

  it('moves a reused receiver to its new member, whichever message comes first', () => {
    const reuse = {
      kind: 'updateCodec',
      data: {
        participantIdentity: '@c:s:C',
        trackId: 'new',
        previousTrackId: 'old',
        encrypted: true,
      },
    };
    const removed = {
      kind: 'removeTransform',
      data: { participantIdentity: '@b:s:B', trackId: 'old' },
    };
    const first = {
      kind: 'decode',
      data: { participantIdentity: '@b:s:B', trackId: 'old' },
    };
    for (const order of [
      [first, removed, reuse],
      [first, reuse, removed],
    ]) {
      const { scope, handle } = wrapped();
      order.forEach((m) => scope.onmessage(message(structuredClone(m))));

      const moves = handle.mock.calls
        .map(([event]) => event.data)
        .filter((m) => m.kind === 'updateCodec')
        .map(({ data }) => [
          data.participantIdentity,
          data.trackId,
          data.previousTrackId,
          data.encrypted,
        ]);
      // The removal names only the old track, so it never reaches the new one,
      // nor does it set up another transform for the old one.
      expect(moves.at(-1)).toEqual(['@c:s:C', 'new', 'old', true]);
    }
  });

  describe('our outgoing media', () => {
    const send = (
      scope: any,
      kind: string,
      participantIdentity: string,
      trackId = 'mine',
    ) =>
      scope.onmessage(
        message({ kind, data: { participantIdentity, trackId } }),
      );
    const pinned = () => {
      const w = wrapped();
      pinOwnIdentity(
        { postMessage: (m: any) => w.scope.onmessage(message(m)) },
        '@me:s:ME',
      );
      return w;
    };

    it('goes out only once our identity is pinned, and only under it', () => {
      const unpinned = wrapped();
      send(unpinned.scope, 'encode', '@me:s:ME');
      expect(unpinned.handle).not.toHaveBeenCalled();

      const { scope, kinds } = pinned();
      // The call server named us someone else when we joined.
      send(scope, 'encode', '@b:s:B');
      send(scope, 'encode', '@me:s:ME');
      // A second pin changes nothing.
      pinOwnIdentity(
        { postMessage: (m: any) => scope.onmessage(message(m)) },
        '@b:s:B',
      );
      send(scope, 'encode', '@b:s:B', 'screen');

      expect(kinds()).toEqual([['encode', '@me:s:ME', undefined]]);
    });

    it('can be published again and shared alongside', () => {
      const { scope, kinds } = pinned();

      send(scope, 'encode', '@me:s:ME');
      scope.onmessage(
        message({
          kind: 'updateCodec',
          data: {
            participantIdentity: '@me:s:ME',
            trackId: 'mine',
            operation: 'encode',
          },
        }),
      );
      send(scope, 'encode', '@me:s:ME');
      send(scope, 'encode', '@me:s:ME', 'screen');

      expect(kinds().map(([kind, ,]) => kind)).toEqual([
        'encode',
        'updateCodec',
        'encode',
        'encode',
      ]);
    });

    it('cannot be taken over for someone else', () => {
      const { scope, kinds, transform } = pinned();

      send(scope, 'encode', '@me:s:ME');
      send(scope, 'decode', '@b:s:B');
      send(scope, 'updateCodec', '@b:s:B');
      send(scope, 'removeTransform', '@b:s:B');
      scope.onrtctransform({
        transformer: {
          options: {
            kind: 'decode',
            participantIdentity: '@b:s:B',
            trackId: 'mine',
          },
        },
      });

      expect(kinds()).toEqual([['encode', '@me:s:ME', undefined]]);
      expect(transform).not.toHaveBeenCalled();
    });

    it('is never received under our own identity', () => {
      const { scope, handle, transform } = pinned();

      for (const kind of ['decode', 'updateCodec', 'setEncrypted']) {
        send(scope, kind, '@me:s:ME', 'theirs');
      }
      scope.onrtctransform({
        transformer: {
          options: {
            kind: 'decode',
            participantIdentity: '@me:s:ME',
            trackId: 'theirs',
          },
        },
      });

      expect(handle).not.toHaveBeenCalled();
      expect(transform).not.toHaveBeenCalled();
    });

    it('is never set up for someone else by a codec update', () => {
      const { scope, kinds } = pinned();

      scope.onmessage(
        message({
          kind: 'updateCodec',
          data: {
            participantIdentity: '@b:s:B',
            trackId: 'mine',
            operation: 'encode',
          },
        }),
      );

      expect(kinds()).toEqual([]);
    });

    it('is not sent through a receiver that was reused', () => {
      const { scope, kinds } = pinned();

      scope.onmessage(
        message({
          kind: 'updateCodec',
          data: {
            participantIdentity: '@b:s:B',
            trackId: 'theirs',
            previousTrackId: 'old',
          },
        }),
      );
      send(scope, 'encode', '@me:s:ME', 'theirs');

      expect(kinds().map(([kind]) => kind)).not.toContain('encode');
    });

    it('is not sent through a track that receives', () => {
      const { scope, kinds } = pinned();

      send(scope, 'decode', '@b:s:B', 'theirs');
      send(scope, 'encode', '@me:s:ME', 'theirs');

      expect(kinds()).toEqual([['decode', '@b:s:B', undefined]]);
    });

    it('includes data, encrypted only under our identity', () => {
      const { scope, kinds } = pinned();
      const request = (participantIdentity: string) =>
        scope.onmessage(
          message({
            kind: 'encryptDataRequest',
            data: { participantIdentity },
          }),
        );

      request('@b:s:B');
      request('@me:s:ME');

      expect(kinds()).toEqual([['encryptDataRequest', '@me:s:ME', undefined]]);
    });

    it('goes the same way through script transforms', () => {
      const { scope, transform } = pinned();
      const encode = (participantIdentity: string, trackId: string) => ({
        transformer: {
          options: { kind: 'encode', participantIdentity, trackId },
        },
      });

      scope.onrtctransform(encode('@b:s:B', 'other'));
      scope.onrtctransform(encode('@me:s:ME', 'mine'));

      expect(
        transform.mock.calls.map(([e]) => e.transformer.options.trackId),
      ).toEqual(['mine']);
    });
  });

  it('fails when the worker has no handler to wrap', () => {
    expect(() =>
      keepDecrypting({ onmessage: null, postMessage: vi.fn() }),
    ).toThrow();
  });

  it("has LiveKit's own worker drop media the server calls unencrypted", async () => {
    const scope = globalThis as any;
    const previous = {
      onmessage: scope.onmessage,
      postMessage: scope.postMessage,
    };
    scope.postMessage = vi.fn();
    scope.onmessage = await liveKitWorker();
    // What comes out of the worker for one audio frame sent in clear.
    const play = async (trackId: string) => {
      const played: unknown[] = [];
      let finish: () => void = () => undefined;
      const finished = new Promise<void>((resolve) => (finish = resolve));
      scope.onmessage(
        message({
          kind: 'decode',
          data: {
            participantIdentity: '@b:s:B',
            trackId,
            encrypted: false,
            readableStream: new ReadableStream({
              start(controller) {
                controller.enqueue({
                  data: new ArrayBuffer(40),
                  timestamp: 1,
                  getMetadata: () => ({}),
                });
                controller.close();
              },
            }),
            writableStream: new WritableStream({
              write: (frame) => void played.push(frame),
              close: finish,
            }),
          },
        }),
      );
      await finished;
      return played.length;
    };
    try {
      expect(await play('unwrapped')).toBe(1);
      keepDecrypting(scope);
      expect(await play('wrapped')).toBe(0);
    } finally {
      scope.onmessage = previous.onmessage;
      scope.postMessage = previous.postMessage;
    }
  });

  it("wraps LiveKit's own worker, replies included", async () => {
    const scope = globalThis as any;
    const previous = {
      onmessage: scope.onmessage,
      postMessage: scope.postMessage,
    };
    const post = vi.fn();
    scope.postMessage = post;
    scope.onmessage = await liveKitWorker();
    try {
      expect(typeof scope.onmessage).toBe('function');
      expect(scope.onmessage).not.toBe(previous.onmessage);
      keepDecrypting(scope);

      scope.onmessage(
        message({
          kind: 'enable',
          data: { participantIdentity: '@b:s:B', enabled: false },
        }),
      );

      // LiveKit acknowledges through the global postMessage, which the
      // wrapper now stands in for.
      const acknowledged = () =>
        post.mock.calls.map(([m]) => m).find((m) => m.kind === 'enable');
      await vi.waitFor(() => expect(acknowledged()).toBeDefined());
      expect(acknowledged()).toMatchObject({
        kind: 'enable',
        data: { participantIdentity: '@b:s:B', enabled: false },
      });
    } finally {
      scope.onmessage = previous.onmessage;
      scope.postMessage = previous.postMessage;
    }
  });
});
