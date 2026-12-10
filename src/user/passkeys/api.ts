import {
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import {
  passkeysMfaBegin,
  passkeysMfaFinish,
  passkeysRegistrationBegin,
  passkeysRegistrationFinish,
  passkeysSigninBegin,
  passkeysSigninFinish,
} from 'waldur-js-client';

import { isPasskeySupported } from 'waldur-shell';
import type { PreparedCeremony } from 'waldur-shell';

/**
 * Ceremony helpers.
 *
 * Each ceremony is split into a `prepare` and a `complete` half, and callers
 * must run `prepare` *before* the click that starts the ceremony.
 *
 * That split is not cosmetic. `navigator.credentials.create()` and `.get()`
 * are gated on transient user activation, and awaiting a network request
 * consumes it: fetching the challenge inside the click handler means the
 * WebAuthn call runs with stale activation and the browser rejects it with
 * NotAllowedError — Safari strictly, Chrome intermittently. The symptom is a
 * button that does nothing at all, because NotAllowedError is also what a
 * genuine user cancellation raises.
 *
 * So: fetch the challenge up front, and let the click do nothing but the
 * WebAuthn call.
 */

// Shared with "Confirm it's you", which lives in waldur-shell so that every
// micro-app has it too.
export { describePasskeyError, isPasskeySupported } from 'waldur-shell';
export type { PreparedCeremony } from 'waldur-shell';

export const prepareRegistration = async (): Promise<PreparedCeremony> => {
  const begin = await passkeysRegistrationBegin();
  return { ceremony: begin.data.ceremony, options: begin.data.options };
};

/** Must be called directly from a click handler, with no await before it. */
export const completeRegistration = async (
  prepared: PreparedCeremony,
  name: string,
) => {
  const credential = await startRegistration({
    optionsJSON: prepared.options,
  });
  const response = await passkeysRegistrationFinish({
    body: { ceremony: prepared.ceremony, name, credential } as any,
  });
  return response.data;
};

export const prepareSignin = async (): Promise<PreparedCeremony> => {
  const begin = await passkeysSigninBegin();
  return { ceremony: begin.data.ceremony, options: begin.data.options };
};

/** Must be called directly from a click handler, with no await before it. */
export const completeSignin = async (prepared: PreparedCeremony) => {
  const credential = await startAuthentication({
    optionsJSON: prepared.options,
  });
  const response = await passkeysSigninFinish({
    body: { ceremony: prepared.ceremony, credential } as any,
  });
  return response.data.token;
};

/**
 * `ceremony` is the pending handle returned by the login endpoint. It is not
 * a token and cannot be used as one.
 */
export const prepareMfa = async (
  ceremony: string,
): Promise<PreparedCeremony> => {
  const begin = await passkeysMfaBegin({ body: { ceremony } as any });
  return { ceremony, options: begin.data.options };
};

/** Must be called directly from a click handler, with no await before it. */
export const completeMfa = async (prepared: PreparedCeremony) => {
  const credential = await startAuthentication({
    optionsJSON: prepared.options,
  });
  const response = await passkeysMfaFinish({
    body: { ceremony: prepared.ceremony, credential } as any,
  });
  return response.data.token;
};

/**
 * Whether this device has a built-in authenticator the site can use —
 * Touch ID, Windows Hello, Android screen lock.
 *
 * Worth surfacing: when it is false the browser's enrolment dialog offers
 * only a phone via QR or a security key, and a user staring at that has no
 * way to tell whether the site is broken or their device simply has nothing
 * to offer.
 */
export const isPlatformAuthenticatorAvailable = async (): Promise<boolean> => {
  if (!isPasskeySupported()) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
};
