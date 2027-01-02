import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';

import { openInvitedProposal } from './openInvitedProposal';

const state = vi.hoisted(() => ({ user: undefined as any }));

vi.mock('@/store/store', () => ({
  default: { getState: () => ({ workspace: { user: state.user } }) },
}));

const invitation = (scope_type: string) => ({ scope_type, scope_uuid: 'u1' });

const offer = (offered: boolean, callManagement = true) => {
  ENV.FEATURES = {
    user: { show_micro_apps: false },
    marketplace: { show_call_management_functionality: callManagement },
  } as any;
  state.user = { micro_apps: { 'applicant-workspace': offered } };
};

describe('openInvitedProposal', () => {
  const features = ENV.FEATURES;

  beforeEach(() => {
    window.location.href = 'http://localhost/invitation/1/';
  });

  afterEach(() => {
    ENV.FEATURES = features;
    state.user = undefined;
  });

  it('opens the proposal in the app for a user who is offered it', () => {
    offer(true);
    expect(openInvitedProposal(invitation('proposal'))).toBe(true);
    expect(window.location.pathname).toBe('/applicant-workspace/proposals/u1/');
  });

  it('leaves a user who is not offered the app to the portal', () => {
    offer(false);
    expect(openInvitedProposal(invitation('proposal'))).toBe(false);
    offer(true, false);
    expect(openInvitedProposal(invitation('proposal'))).toBe(false);
    expect(window.location.pathname).toBe('/invitation/1/');
  });

  it.each(['customer', 'project', 'call', 'offering'])(
    'leaves an invitation to a %s to the portal',
    (scopeType) => {
      offer(true);
      expect(openInvitedProposal(invitation(scopeType))).toBe(false);
      expect(openInvitedProposal(undefined)).toBe(false);
      expect(window.location.pathname).toBe('/invitation/1/');
    },
  );
});
