import { removePushSubscription } from '@/matrix/chat/pushSubscription';
import { teardownRealtimeConsumers } from '@/realtime/useRealtimeConnection';

/**
 * What an explicit logout lets go of while the token still says whose it is:
 * - this session's event consumers: the backend tears down their RabbitMQ
 *   queues and users, so the token stops working as a broker credential at
 *   once instead of after the daily stale sweep. Not gated on the
 *   realtime_updates flag: cleanup is guarded by what exists (an empty set
 *   when the feature never ran), so consumers can't leak if the flag changes;
 * - this browser's push subscription: otherwise it keeps getting this user's
 *   notifications until someone signs in here again.
 *
 * Best-effort and bounded: logout must never hang on it. Never rejects.
 */
export const releaseSession = (): Promise<unknown> =>
  Promise.race([
    Promise.all([teardownRealtimeConsumers(), removePushSubscription()]),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]);
