import { createSharedStorage } from './sharedStorage';
import type { CurrentUser } from './useCurrentUser';

// Always part of the portal's profile page, whatever the operator enabled:
// CORE_PROFILE_ATTRIBUTES in src/user/support/profileAttributes.ts.
const CORE_PROFILE_ATTRIBUTES = [
  'username',
  'email',
  'first_name',
  'last_name',
  'full_name',
];

/** What a user still has to do before an app opens its pages. */
export type AccountStep =
  { step: 'terms' } | { step: 'profile'; missingFields: string[] };

/**
 * What holds the user back, by the portal's rule (isUserValid in
 * src/user/UsersService.ts), or undefined when nothing does. Staff and support
 * are never held back. Staff impersonating a user may not accept the terms for
 * them, so missing terms do not lock them out.
 *
 * `enabledAttributes` is the deployment's ENABLED_USER_PROFILE_ATTRIBUTES: a
 * required field the profile page does not show cannot be filled in there.
 */
export const getAccountStep = (
  user: CurrentUser | null,
  enabledAttributes: string[] = [],
  isImpersonating = Boolean(createSharedStorage('auth/impersonation').get()),
): AccountStep | undefined => {
  if (!user || user.isStaff || user.isSupport) return undefined;
  if (!user.termsAccepted && !isImpersonating) return { step: 'terms' };
  const missingFields = user.missingProfileFields.filter(
    (field) =>
      CORE_PROFILE_ATTRIBUTES.includes(field) ||
      enabledAttributes.includes(field),
  );
  return missingFields.length ? { step: 'profile', missingFields } : undefined;
};
