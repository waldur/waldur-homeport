/**
 * An in-memory BroadcastChannel for tests. Install it with
 * `vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)`.
 *
 * As in a browser, a message reaches every other open channel of the same
 * name and never the one that sent it. It arrives at once, not a task later,
 * so a test needs no real timers to see it. A new channel stands in for
 * another tab.
 */
export class FakeBroadcastChannel {
  static readonly open = new Set<FakeBroadcastChannel>();

  onmessage: ((event: MessageEvent) => void) | null = null;

  constructor(readonly name: string) {
    FakeBroadcastChannel.open.add(this);
  }

  postMessage(data: unknown) {
    if (!FakeBroadcastChannel.open.has(this)) {
      throw new DOMException('Channel is closed', 'InvalidStateError');
    }
    FakeBroadcastChannel.open.forEach((other) => {
      if (other !== this && other.name === this.name) {
        other.onmessage?.(new MessageEvent('message', { data }));
      }
    });
  }

  close() {
    FakeBroadcastChannel.open.delete(this);
  }
}
