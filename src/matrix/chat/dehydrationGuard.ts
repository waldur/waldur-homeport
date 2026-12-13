import { captureMessage } from '@sentry/react';
import type { MatrixClient } from 'matrix-js-sdk';

/**
 * The errcode of the answer homeserverFetch gives a dehydrated device upload
 * it defers. Waldur's own, so it is never mistaken for the homeserver's.
 */
export const DEHYDRATION_DEFERRED = 'WALDUR_DEHYDRATION_DEFERRED';

// matrix-js-sdk's CryptoEvent.RehydrationProgress, re-emitted by the client.
const REHYDRATION_PROGRESS = 'dehydration.RehydrationProgress';

export const BACKUP_CHECK_INTERVAL_MS = 2_000;
/** How long the rehydrated keys may take to reach the backup. */
export const BACKUP_WAIT_MS = 120_000;

/**
 * Keeps the old dehydrated device until the room keys read from it are in
 * the key backup.
 *
 * Rehydrating reads the keys sent while the user had no client open, and
 * matrix-js-sdk then uploads a new dehydrated device at once. Tuwunel deletes
 * the old one with its queued keys, while the backup gets them only after a
 * random delay of up to ten seconds. Crypto lives in memory, so a reload,
 * a closed tab or a crash in between lost those keys for good, and the
 * messages they open could never be decrypted.
 *
 * So the upload is deferred (homeserverFetch answers it without sending)
 * until the backup holds every key, and the new device is made then. Should
 * that not happen, this session makes none: the old device keeps its keys
 * for the next session to rehydrate.
 */
export class DehydrationGuard {
  private client: MatrixClient | null = null;
  private rehydratedKeys = false;
  private waiting = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly onRehydrationProgress = (roomKeyCount: number) => {
    if (roomKeyCount > 0) this.rehydratedKeys = true;
  };

  /**
   * The old dehydrated device is kept and still holds the keys read from it,
   * so a new session would read them from it again.
   */
  get holdingOldDevice() {
    return this.rehydratedKeys || this.waiting;
  }

  attach(client: MatrixClient) {
    this.client = client;
    client.on(REHYDRATION_PROGRESS as any, this.onRehydrationProgress);
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.client?.removeListener(
      REHYDRATION_PROGRESS as any,
      this.onRehydrationProgress,
    );
    this.client = null;
  }

  /** Whether to defer a dehydrated device upload; starts the wait if so. */
  deferUpload(): boolean {
    if (!this.rehydratedKeys) return false;
    if (!this.waiting) {
      this.waiting = true;
      const client = this.client;
      void this.waitForBackup(client)
        .catch(() => (this.client === client ? 'error' : 'stopped'))
        .then((outcome) => {
          if (outcome === 'replaced') return;
          // matrix-js-sdk does not retry a deferred upload, so nothing is
          // left to hold back: a later upload (a reset, say) goes through.
          this.waiting = false;
          this.rehydratedKeys = false;
          if (outcome !== 'stopped') {
            // The old device then keeps every key sent to it, and each
            // session reads them all again: worth seeing if it persists.
            captureMessage('Matrix chat kept the old dehydrated device', {
              level: 'warning',
              tags: { feature: 'matrix-chat' },
              extra: { reason: outcome },
            });
          }
        });
    }
    return true;
  }

  private async waitForBackup(client: MatrixClient | null) {
    const crypto = client?.getCrypto();
    if (!crypto || !(await crypto.getActiveSessionBackupVersion())) {
      return 'no-backup';
    }
    const deadline = Date.now() + BACKUP_WAIT_MS;
    while (Date.now() < deadline) {
      await new Promise<void>((resolve) => {
        this.timer = setTimeout(resolve, BACKUP_CHECK_INTERVAL_MS);
      });
      if (this.client !== client) return 'stopped';
      // Not on CryptoApi: the backup's own progress events only tell about
      // one upload pass, which may have counted before the rehydrated keys
      // were stored.
      const counts: { total: number; backedUp: number } = await (crypto as any)
        .getOlmMachineOrThrow()
        .roomKeyCounts();
      if (this.client !== client) return 'stopped';
      if (counts.total === counts.backedUp) {
        // Keys rehydrated again from here on start a new wait.
        this.rehydratedKeys = false;
        this.waiting = false;
        try {
          await crypto.startDehydration({ rehydrate: false });
        } catch (error) {
          if (this.client === client) reportDehydrationFailure(error);
        }
        return 'replaced';
      }
    }
    return 'timeout';
  }
}

/** Report a failed dehydration start, but not an upload Waldur deferred. */
export const reportDehydrationFailure = (error: unknown) => {
  if (
    (error as { errcode?: string } | null)?.errcode === DEHYDRATION_DEFERRED
  ) {
    return;
  }
  // eslint-disable-next-line no-console
  console.warn('Matrix chat could not start device dehydration:', error);
  // Reported so a failure that persists is seen: messages sent while the
  // user has no drawer open then never reach them. The error's kind only,
  // never its message, which comes from crypto code.
  captureMessage('Matrix chat could not start device dehydration', {
    level: 'warning',
    tags: { feature: 'matrix-chat' },
    extra: { error: (error as Error)?.name ?? typeof error },
  });
};
