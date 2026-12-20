import type { MatrixClient, MatrixEvent } from 'matrix-js-sdk';

/**
 * The SDK keeps an event that failed to send, and refuses every later one in
 * its room until that one is resent or cancelled. Waldur resends nothing by
 * itself: whoever sent it is told, and sends it anew.
 */
export function dropFailedSends(client: MatrixClient) {
  client.on('Room.localEchoUpdated' as any, (event: MatrixEvent) => {
    if (event.status === 'not_sent') client.cancelPendingEvent(event);
  });
}
