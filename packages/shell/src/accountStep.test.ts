import { describe, expect, it } from 'vitest';

import { getAccountStep } from './accountStep';
import { CurrentUser } from './useCurrentUser';

const user = (overrides: Partial<CurrentUser> = {}) =>
  ({
    uuid: 'u1',
    isStaff: false,
    isSupport: false,
    termsAccepted: true,
    missingProfileFields: [],
    ...overrides,
  }) as CurrentUser;

describe('getAccountStep', () => {
  it('holds nobody back whose terms and profile are in order', () => {
    expect(getAccountStep(user())).toBeUndefined();
    expect(getAccountStep(null)).toBeUndefined();
  });

  it('asks for the terms before the profile', () => {
    expect(
      getAccountStep(
        user({ termsAccepted: false, missingProfileFields: ['email'] }),
      ),
    ).toEqual({ step: 'terms' });
  });

  it('counts only the missing fields the profile page shows', () => {
    const incomplete = user({
      missingProfileFields: ['first_name', 'phone_number', 'gender'],
    });
    expect(getAccountStep(incomplete, ['phone_number'])).toEqual({
      step: 'profile',
      missingFields: ['first_name', 'phone_number'],
    });
    expect(
      getAccountStep(user({ missingProfileFields: ['gender'] })),
    ).toBeUndefined();
  });

  it.each(['isStaff', 'isSupport'])('never holds %s back', (role) => {
    expect(
      getAccountStep(
        user({
          [role]: true,
          termsAccepted: false,
          missingProfileFields: ['email'],
        }),
      ),
    ).toBeUndefined();
  });

  it('holds staff impersonating a user back by the profile only', () => {
    expect(
      getAccountStep(user({ termsAccepted: false }), [], true),
    ).toBeUndefined();
    expect(
      getAccountStep(
        user({ termsAccepted: false, missingProfileFields: ['email'] }),
        [],
        true,
      ),
    ).toEqual({ step: 'profile', missingFields: ['email'] });
  });
});
