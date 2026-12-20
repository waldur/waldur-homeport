interface WorkerScope {
  onmessage: ((event: MessageEvent) => unknown) | null;
  onrtctransform?: ((event: any) => unknown) | null;
  postMessage: (message: any, ...rest: any[]) => void;
}

// Messages that set a transform up for a participant's media.
const TRANSFORM_KINDS = new Set([
  'decode',
  'encode',
  'updateCodec',
  'setEncrypted',
]);

// The page's message naming our own identity (see pinOwnIdentity).
const PIN_OWN_IDENTITY = 'waldurOwnIdentity';

/**
 * Tells a worker wrapped by keepDecrypting who we are, before anything else:
 * it sends media under no other identity. Ours is the one our media keys and
 * call token are for; the call server, which names us when we join, could
 * otherwise have our media encrypted with another member's key and shown as
 * theirs.
 */
export function pinOwnIdentity(
  worker: { postMessage: (message: unknown) => void },
  identity: string,
): void {
  worker.postMessage({ kind: PIN_OWN_IDENTITY, identity });
}

const isIdentity = (value: unknown): value is string =>
  typeof value === 'string' && value !== '';

// Stands in for a participant without an identity: decrypting, and never
// given a key, so whatever arrives for it is dropped. A transform the server
// moves to such a participant is moved here rather than left on the
// participant it had, whose media would then show under another name.
const NO_IDENTITY = '\u0000no-identity';

/**
 * Makes LiveKit's E2EE worker in `scope` decrypt every participant's media,
 * whatever it is told. Out of the box it passes a track's frames through as
 * they come when the track is marked as not encrypted, which LiveKit does
 * whenever the call server announces it as such. The server could then play
 * any media under anyone's name. Here every received track is marked as
 * encrypted, our own media is never sent in clear, and a transform without a
 * participant, or one whose track was removed, moves to a participant that has
 * no keys: media that arrives in clear, or under a name it was not sent with,
 * fails to decrypt and is dropped. Nothing is received under our own identity,
 * and no data packets are: decrypting either with an old key of ours makes the
 * worker send our media with that key again, which a member who has left may
 * still hold. Calls here use no LiveKit data.
 */
export function keepDecrypting(scope: WorkerScope): void {
  const handle = scope.onmessage;
  if (typeof handle !== 'function') {
    throw new Error('The E2EE worker has no message handler to wrap');
  }
  // Our own outgoing tracks and whose they are. The worker finds transforms
  // by track id alone, so a request naming one of these for someone else
  // would encrypt our media for them: other members would see it as theirs.
  // Our own identity is the page's to say, not the call server's, which
  // names us when we join: media goes out only under the one the page pinned.
  let ownIdentity: string | undefined;
  const sending = new Set<string>();
  // Received tracks and who each is decrypted for.
  const receiving = new Map<string, unknown>();
  // Whether a transform request is to be refused.
  const refused = (kind: unknown, data: any, identity: unknown) => {
    const trackId = data?.trackId;
    if (kind === 'updateCodec' && data?.operation === 'encode') {
      return !ownIdentity || identity !== ownIdentity;
    }
    if (kind === 'encode') {
      if (!ownIdentity || identity !== ownIdentity) return true;
      if (typeof trackId !== 'string' || receiving.has(trackId)) return true;
      sending.add(trackId);
      return false;
    }
    if (ownIdentity && identity === ownIdentity) return true;
    if (typeof trackId !== 'string') return false;
    if (sending.has(trackId)) return true;
    // A removal that comes after the track went to someone else is not theirs.
    if (kind === 'removeTransform') return receiving.get(trackId) !== identity;
    // A codec update moves a reused receiver to the track it names.
    if (kind === 'updateCodec') receiving.delete(data?.previousTrackId);
    receiving.set(trackId, identity);
    return false;
  };
  // What the page asked for in the enables rewritten here, so that the
  // worker's acknowledgement reports that and not the rewrite.
  const requested = new WeakMap<object, boolean>();
  const post = scope.postMessage.bind(scope);

  scope.onmessage = function (event: MessageEvent) {
    const message = event.data;
    const data = message?.data;
    if (message?.kind === PIN_OWN_IDENTITY) {
      if (!ownIdentity && isIdentity(message.identity)) {
        ownIdentity = message.identity;
      }
      return;
    }
    if (
      (TRANSFORM_KINDS.has(message?.kind) ||
        message?.kind === 'removeTransform') &&
      refused(message.kind, data, data?.participantIdentity)
    ) {
      return;
    }
    if (message?.kind === 'decryptDataRequest') {
      // Answered, as the page holds back later packets until it is.
      post({
        kind: 'error',
        data: {
          error: { name: 'Error', message: 'Call data is not received' },
          uuid: data?.uuid,
        },
      });
      return;
    }
    // Data we send is ours too.
    if (
      message?.kind === 'encryptDataRequest' &&
      (!ownIdentity || data?.participantIdentity !== ownIdentity)
    ) {
      return;
    }
    if (message?.kind === 'removeTransform') {
      // LiveKit would leave the transform without a participant, passing
      // frames through; kept on its participant instead, a receiver the
      // server reuses for someone else would play their media under that
      // name until it is moved.
      receiving.set(data.trackId, NO_IDENTITY);
      return handle.call(this, {
        data: {
          kind: 'updateCodec',
          data: {
            participantIdentity: NO_IDENTITY,
            trackId: message.data?.trackId,
            encrypted: true,
          },
        },
      } as MessageEvent);
    }
    if (message?.kind === 'enable' && message.data) {
      requested.set(message, message.data.enabled);
      message.data.enabled = true;
    } else if (TRANSFORM_KINDS.has(message?.kind) && message.data) {
      if (!isIdentity(message.data.participantIdentity)) {
        message.data.participantIdentity = NO_IDENTITY;
      }
      if (message.kind !== 'encode') message.data.encrypted = true;
    }
    return handle.call(this, event);
  };

  // Safari and Firefox set transforms up through this event, not a message.
  const transform = scope.onrtctransform;
  if (typeof transform === 'function') {
    scope.onrtctransform = function (event: any) {
      const transformer = event?.transformer;
      if (!transformer?.options) return;
      const { kind } = transformer.options;
      const participantIdentity = isIdentity(
        transformer.options.participantIdentity,
      )
        ? transformer.options.participantIdentity
        : NO_IDENTITY;
      if (refused(kind, transformer.options, participantIdentity)) return;
      // A copy of what the worker reads, so that the identity it sees is
      // the one decided here, however the browser hands out the options.
      return transform.call(this, {
        transformer: {
          readable: transformer.readable,
          writable: transformer.writable,
          options: {
            ...transformer.options,
            participantIdentity,
            ...(kind === 'encode' ? {} : { encrypted: true }),
          },
        },
      });
    };
  }

  // The page takes the worker's acknowledgement for the state it asked for.
  scope.postMessage = (message: any, ...rest: any[]) => {
    if (message && requested.has(message)) {
      const enabled = requested.get(message);
      return post({ ...message, data: { ...message.data, enabled } }, ...rest);
    }
    return post(message, ...rest);
  };
}
