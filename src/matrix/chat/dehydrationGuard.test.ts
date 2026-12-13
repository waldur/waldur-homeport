import { captureMessage } from '@sentry/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BACKUP_CHECK_INTERVAL_MS,
  BACKUP_WAIT_MS,
  DEHYDRATION_DEFERRED,
  DehydrationGuard,
  reportDehydrationFailure,
} from './dehydrationGuard';

vi.mock('@sentry/react', () => ({ captureMessage: vi.fn() }));

/** A fake client holding `counts.total` room keys, `counts.backedUp` of them in the backup. */
const makeClient = (
  options: {
    version?: string | null;
    counts?: { total: number; backedUp: number };
  } = {},
) => {
  const handlers: Record<string, (...args: any[]) => void> = {};
  const counts = options.counts ?? { total: 2, backedUp: 2 };
  const olmMachine = {
    roomKeyCounts: vi.fn(() => Promise.resolve({ ...counts })),
  };
  const crypto = {
    getActiveSessionBackupVersion: vi.fn(() =>
      Promise.resolve(options.version === undefined ? '7' : options.version),
    ),
    getOlmMachineOrThrow: () => olmMachine,
    startDehydration: vi.fn(() => Promise.resolve()),
  };
  const client = {
    handlers,
    counts,
    crypto,
    olmMachine,
    getCrypto: () => crypto,
    on: vi.fn((event: string, handler: any) => {
      handlers[event] = handler;
    }),
    removeListener: vi.fn(),
  };
  return client as any;
};

const rehydrate = (client: any, roomKeys: number) => {
  if (roomKeys) {
    client.handlers['dehydration.RehydrationProgress'](roomKeys, roomKeys);
  }
};

describe('DehydrationGuard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('lets the upload go before anything was rehydrated', () => {
    const guard = new DehydrationGuard();
    guard.attach(makeClient());

    expect(guard.deferUpload()).toBe(false);
  });

  it('defers the upload once rehydration brought room keys', () => {
    const client = makeClient();
    const guard = new DehydrationGuard();
    guard.attach(client);

    rehydrate(client, 2);

    expect(guard.deferUpload()).toBe(true);
  });

  it('replaces the dehydrated device once every key is in the backup', async () => {
    const client = makeClient();
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    expect(client.crypto.startDehydration).toHaveBeenCalledWith({
      rehydrate: false,
    });
    // The replacement's own upload goes through.
    expect(guard.deferUpload()).toBe(false);
  });

  it('waits while keys are still to be backed up', async () => {
    const client = makeClient({ counts: { total: 3, backedUp: 1 } });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(3 * BACKUP_CHECK_INTERVAL_MS);
    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
    expect(guard.deferUpload()).toBe(true);

    client.counts.backedUp = 3;
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    expect(client.crypto.startDehydration).toHaveBeenCalledTimes(1);
  });

  it('holds the old device from rehydration until it is replaced', async () => {
    const client = makeClient();
    const guard = new DehydrationGuard();
    guard.attach(client);
    expect(guard.holdingOldDevice).toBe(false);

    rehydrate(client, 2);
    expect(guard.holdingOldDevice).toBe(true);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    expect(guard.holdingOldDevice).toBe(false);
  });

  it('stops holding the old device once it gives up waiting', async () => {
    const client = makeClient({ version: null });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    expect(guard.holdingOldDevice).toBe(false);
  });

  it('waits only once, however often the upload is tried', async () => {
    const client = makeClient();
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    expect(client.crypto.startDehydration).toHaveBeenCalledTimes(1);
  });

  it('keeps the old device when there is no backup to wait for', async () => {
    const client = makeClient({ version: null });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_WAIT_MS * 2);

    expect(client.olmMachine.roomKeyCounts).not.toHaveBeenCalled();
    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
  });

  it('lets a later upload go once it gave up waiting', async () => {
    const client = makeClient({ version: null });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(0);

    expect(guard.deferUpload()).toBe(false);
  });

  it('waits again for keys rehydrated after a replacement', async () => {
    const client = makeClient();
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);
    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    rehydrate(client, 1);

    expect(guard.deferUpload()).toBe(true);
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);
    expect(client.crypto.startDehydration).toHaveBeenCalledTimes(2);
  });

  it('keeps the old device when the keys are not backed up in time', async () => {
    const client = makeClient({ counts: { total: 2, backedUp: 0 } });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(
      BACKUP_WAIT_MS + BACKUP_CHECK_INTERVAL_MS,
    );
    const checks = client.olmMachine.roomKeyCounts.mock.calls.length;
    client.counts.backedUp = 2;
    await vi.advanceTimersByTimeAsync(10 * BACKUP_CHECK_INTERVAL_MS);

    expect(client.olmMachine.roomKeyCounts).toHaveBeenCalledTimes(checks);
    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
  });

  it('keeps the old device when the keys cannot be counted', async () => {
    const client = makeClient();
    client.olmMachine.roomKeyCounts.mockRejectedValue(new Error('stopped'));
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_WAIT_MS * 2);

    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
  });

  it('stops waiting once its client stops', async () => {
    const client = makeClient({ counts: { total: 2, backedUp: 0 } });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);
    guard.stop();
    client.counts.backedUp = 2;
    await vi.advanceTimersByTimeAsync(5 * BACKUP_CHECK_INTERVAL_MS);

    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
    expect(client.removeListener).toHaveBeenCalled();
  });

  it('does not replace the device after its client stopped mid-check', async () => {
    let answer: () => void = () => undefined;
    const client = makeClient();
    client.olmMachine.roomKeyCounts.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = () => resolve({ total: 2, backedUp: 2 });
        }),
    );
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);
    guard.stop();
    answer();
    await vi.advanceTimersByTimeAsync(0);

    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
  });

  it('keeps the old device when the backup cannot be read', async () => {
    const client = makeClient();
    client.crypto.getActiveSessionBackupVersion.mockRejectedValue(
      new Error('null pointer passed to rust'),
    );
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_WAIT_MS * 2);

    expect(client.crypto.startDehydration).not.toHaveBeenCalled();
  });

  it('reports giving up, so a device that is never replaced is seen', async () => {
    const client = makeClient({ counts: { total: 2, backedUp: 0 } });
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(
      BACKUP_WAIT_MS + BACKUP_CHECK_INTERVAL_MS,
    );

    expect(captureMessage).toHaveBeenCalledWith(
      'Matrix chat kept the old dehydrated device',
      expect.objectContaining({ extra: { reason: 'timeout' } }),
    );
  });

  it('does not report a replacement cut short by its client stopping', async () => {
    let fail: () => void = () => undefined;
    const client = makeClient();
    client.crypto.startDehydration.mockImplementation(
      () => new Promise((_, reject) => (fail = () => reject(new Error('x')))),
    );
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);
    guard.stop();
    fail();
    await vi.advanceTimersByTimeAsync(0);

    expect(captureMessage).not.toHaveBeenCalled();
  });

  it('does not report keys that cannot be counted after its client stopped', async () => {
    let fail: () => void = () => undefined;
    const client = makeClient();
    client.olmMachine.roomKeyCounts.mockImplementation(
      () => new Promise((_, reject) => (fail = () => reject(new Error('x')))),
    );
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);
    guard.stop();
    fail();
    await vi.advanceTimersByTimeAsync(0);

    expect(captureMessage).not.toHaveBeenCalled();
  });

  it('reports a replacement that fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const client = makeClient();
    client.crypto.startDehydration.mockRejectedValue(new TypeError('boom'));
    const guard = new DehydrationGuard();
    guard.attach(client);
    rehydrate(client, 2);

    guard.deferUpload();
    await vi.advanceTimersByTimeAsync(BACKUP_CHECK_INTERVAL_MS);

    expect(captureMessage).toHaveBeenCalledWith(
      'Matrix chat could not start device dehydration',
      expect.objectContaining({ extra: { error: 'TypeError' } }),
    );
    warn.mockRestore();
  });
});

// The guard reaches the olm machine through a private matrix-js-sdk method;
// this fails on an upgrade that drops it, instead of the guard giving up on
// every session.
describe('matrix-js-sdk internals the guard relies on', () => {
  it('still has getOlmMachineOrThrow', async () => {
    const { RustCrypto } =
      await import('matrix-js-sdk/lib/rust-crypto/rust-crypto');

    expect(typeof (RustCrypto.prototype as any).getOlmMachineOrThrow).toBe(
      'function',
    );
  });
});

describe('reportDehydrationFailure', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('stays silent about an upload it deferred', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    reportDehydrationFailure(
      Object.assign(new Error('deferred'), { errcode: DEHYDRATION_DEFERRED }),
    );

    expect(warn).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('reports any other failure without its text', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    reportDehydrationFailure(new Error('secret detail'));

    expect(warn).toHaveBeenCalled();
    expect(captureMessage).toHaveBeenCalledWith(
      'Matrix chat could not start device dehydration',
      expect.objectContaining({ extra: { error: 'Error' } }),
    );
    expect(JSON.stringify(vi.mocked(captureMessage).mock.calls)).not.toContain(
      'secret detail',
    );
    warn.mockRestore();
  });
});
