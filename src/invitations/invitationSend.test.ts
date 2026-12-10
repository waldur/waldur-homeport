import { describe, expect, it } from 'vitest';

import {
  invitationCanBeSent,
  invitationSendErrorMessage,
  invitationSendSuccessMessage,
  invitationSendTitle,
  invitationSendTooltip,
  multiInvitationIsFirstSend,
  multiInvitationSendTitle,
  multiInvitationSendTooltip,
} from './invitationSend';

describe('invitationCanBeSent', () => {
  it('allows a held invitation as well as one that was already sent', () => {
    expect(invitationCanBeSent('pending')).toBe(true);
    expect(invitationCanBeSent('expired')).toBe(true);
    expect(invitationCanBeSent('canceled')).toBe(true);
    expect(invitationCanBeSent('project')).toBe(true);
  });

  it('refuses a requested, rejected, or accepted invitation', () => {
    expect(invitationCanBeSent('requested')).toBe(false);
    expect(invitationCanBeSent('rejected')).toBe(false);
    expect(invitationCanBeSent('accepted')).toBe(false);
  });
});

describe('invitation send copy', () => {
  it('names the first send of a held invitation as a send', () => {
    expect(invitationSendTitle('project')).toBe('Send');
    expect(invitationSendSuccessMessage('project')).toBe(
      'Invitation has been sent.',
    );
    expect(invitationSendErrorMessage('project')).toBe(
      'Unable to send invitation.',
    );
    expect(invitationSendTooltip('project', true)).toMatch(
      /Sends now if the hold has ended/,
    );
  });

  it('keeps resend for an invitation that was already sent', () => {
    expect(invitationSendTitle('pending')).toBe('Resend');
    expect(invitationSendSuccessMessage('expired')).toBe(
      'Invitation has been sent again.',
    );
    expect(invitationSendTooltip('pending', true)).toBeUndefined();
  });

  it('explains a missing permission before the state', () => {
    expect(invitationSendTooltip('project', false)).toMatch(/permission/);
  });

  it('names a selection of held invitations as a send', () => {
    expect(multiInvitationIsFirstSend(['project', 'project'])).toBe(true);
    expect(multiInvitationSendTitle(['project', 'project'])).toBe('Send');
    expect(multiInvitationIsFirstSend(['project', 'pending'])).toBe(false);
    expect(multiInvitationIsFirstSend([])).toBe(false);
    expect(multiInvitationSendTitle(['project', 'pending'])).toBe('Resend');
    expect(
      multiInvitationSendTooltip([
        { state: 'project', canManage: true },
        { state: 'pending', canManage: true },
      ]),
    ).toMatch(/waiting for the project start/);
  });

  it('stops a selection that includes an invitation that cannot be sent', () => {
    expect(
      multiInvitationSendTooltip([
        { state: 'pending', canManage: true },
        { state: 'accepted', canManage: true },
      ]),
    ).toMatch(/held for the project start/);
  });
});
