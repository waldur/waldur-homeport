import { startAuthentication } from '@simplewebauthn/browser';
import { client } from 'waldur-js-client/client.gen';

/**
 * The passkey half of "Confirm it's you", and the helpers every passkey
 * ceremony shares. A ceremony is split into `prepare` and `complete`, and
 * callers run `prepare` *before* the click that starts it:
 * `navigator.credentials.get()` is gated on transient user activation, and
 * awaiting a network request inside the click handler uses it up, so the
 * browser refuses the call with NotAllowedError (Safari strictly, Chrome
 * intermittently), which looks exactly like the user cancelling.
 */

export interface PreparedCeremony {
  ceremony: string;
  options: any;
}

// The re-authentication endpoints are not yet in the published
// waldur-js-client exports, so they are called through the client by URL.
const postJson = (url: string, body: object) =>
  client.post({
    url,
    body,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * POST /api/reauthentication/passkey/begin/: a challenge for one of the
 * user's own passkeys, for a grant for `action`.
 */
export const prepareReauthentication = async (
  action: string,
): Promise<PreparedCeremony> => {
  const begin = await postJson('/api/reauthentication/passkey/begin/', {
    action,
  });
  const data = begin.data as PreparedCeremony;
  return { ceremony: data.ceremony, options: data.options };
};

/**
 * POST /api/reauthentication/passkey/finish/, after the assertion. Resolves
 * with the grant. Must be called directly from a click handler, with no
 * await before it.
 */
export const completeReauthentication = async (
  action: string,
  prepared: PreparedCeremony,
): Promise<string> => {
  const credential = await startAuthentication({
    optionsJSON: prepared.options,
  });
  const response = await postJson('/api/reauthentication/passkey/finish/', {
    action,
    ceremony: prepared.ceremony,
    credential,
  });
  return (response.data as { grant: string }).grant;
};

/** Whether this browser can do WebAuthn at all. */
export const isPasskeySupported = () =>
  typeof window !== 'undefined' &&
  typeof window.PublicKeyCredential !== 'undefined';

/**
 * Turn a WebAuthn DOMException into something a user can act on.
 *
 * NotAllowedError is deliberately *not* treated as a silent cancellation. It
 * is what the browser raises both when the user dismisses the prompt and when
 * the call was refused outright (stale activation, wrong RP ID, an origin the
 * server does not allow), and swallowing it turns a real misconfiguration
 * into a button that does nothing.
 */
export const describePasskeyError = (error: any): string | null => {
  const name = error?.name;
  if (name === 'AbortError') {
    // The page navigated away or an explicit AbortController fired: nothing
    // the user did, and nothing to report.
    return null;
  }
  if (name === 'NotAllowedError') {
    return 'Passkey prompt was dismissed or refused by the browser. If you did not dismiss it, check that the site is served over HTTPS or localhost.';
  }
  if (name === 'InvalidStateError') {
    return 'This device already has a passkey registered for this account.';
  }
  if (name === 'NotSupportedError') {
    return 'This device does not offer an authenticator this site can use.';
  }
  if (name === 'SecurityError') {
    return 'The site origin is not allowed to use passkeys. This usually means the configured passkey domain does not match the address in the address bar.';
  }
  return null;
};
