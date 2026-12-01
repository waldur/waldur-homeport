/**
 * A message to this browser's other tabs of the portal. One BroadcastChannel
 * per tab and name, shared by every subscriber: a channel never hears its own
 * message, but a second channel of the same name in the same tab would.
 *
 * Best effort: where BroadcastChannel is missing or refused (a sandboxed
 * frame), nothing is sent or heard.
 */
export const createTabChannel = <T>(name: string) => {
  let channel: BroadcastChannel | null = null;
  const listeners = new Set<(message: T) => void>();

  const open = () => {
    if (channel || typeof BroadcastChannel === 'undefined') return;
    try {
      channel = new BroadcastChannel(name);
      channel.onmessage = (event: MessageEvent<T>) =>
        listeners.forEach((listener) => listener(event.data));
    } catch {
      channel = null;
    }
  };

  return {
    subscribe(listener: (message: T) => void): () => void {
      listeners.add(listener);
      open();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && channel) {
          channel.close();
          channel = null;
        }
      };
    },

    post(message: T): void {
      if (typeof BroadcastChannel === 'undefined') return;
      try {
        if (channel) {
          channel.postMessage(message);
          return;
        }
        // Nobody in this tab listens, so a channel of its own can't echo.
        const once = new BroadcastChannel(name);
        once.postMessage(message);
        once.close();
      } catch {
        // Refused or closed.
      }
    },
  };
};
