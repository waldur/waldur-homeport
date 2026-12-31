import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';

import { getCivilNumberOptions } from './civilNumber';
import { getInvitationDialogSize } from './getInvitationDialogSize';

describe('getCivilNumberOptions', () => {
  const core = ENV.plugins.WALDUR_CORE;
  const features = ENV.FEATURES;

  const setUp = (allowed?: string[], invitations = {}) => {
    ENV.plugins.WALDUR_CORE = { ...core, INVITATION_ALLOWED_FIELDS: allowed };
    ENV.FEATURES = { ...features, invitations } as any;
  };

  beforeEach(() => setUp());
  afterEach(() => {
    ENV.plugins.WALDUR_CORE = core;
    ENV.FEATURES = features;
  });

  it('asks for the number where the backend accepts it', () => {
    setUp(['full_name', 'civil_number'], { civil_number_required: true });
    expect(getCivilNumberOptions()).toMatchObject({ required: true });
    expect(getInvitationDialogSize()).toBe('xl');
  });

  it('leaves it out where the backend would drop it, even if required', () => {
    setUp(['full_name'], { civil_number_required: true });
    expect(getCivilNumberOptions()).toBeUndefined();
    expect(getInvitationDialogSize()).toBe('lg');
    setUp([]);
    expect(getCivilNumberOptions()).toBeUndefined();
  });

  it('asks as before when the backend does not say', () => {
    expect(getCivilNumberOptions()).toMatchObject({ required: false });
  });

  it('leaves it out when it is concealed', () => {
    setUp(['civil_number'], { conceal_civil_number: true });
    expect(getCivilNumberOptions()).toBeUndefined();
  });
});
