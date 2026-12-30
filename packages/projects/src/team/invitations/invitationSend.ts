import { translate } from 'waldur-i18n-runtime';

/**
 * States the send action accepts. `project` is an invitation held for a
 * future project start: the server sends it when the organization allows
 * acceptance before that date, or once the date has arrived, and refuses it
 * while the hold is still in force.
 */
const SENDABLE_STATES = ['pending', 'expired', 'canceled', 'project'];

export const invitationCanBeSent = (state: string) =>
  SENDABLE_STATES.includes(state);

export const invitationSendTitle = (state: string) =>
  state === 'project' ? translate('Send') : translate('Resend');

const heldInvitationTooltip = () =>
  translate(
    'Sends now if the hold has ended: the organization allows acceptance before the project start date, or that date has arrived. Otherwise the invitation stays held.',
  );

const unavailableStateTooltip = () =>
  translate(
    'Only pending, expired, canceled, and invitations held for the project start can be sent.',
  );

const noPermissionTooltip = () =>
  translate("You don't have permission to send this invitation.");

/**
 * Tooltip for one invitation. A held invitation stays enabled: the server
 * decides whether the hold has ended.
 */
export const invitationSendTooltip = (
  state: string,
  canManage: boolean,
): string | undefined => {
  if (!canManage) {
    return noPermissionTooltip();
  }
  if (state === 'project') {
    return heldInvitationTooltip();
  }
  if (!invitationCanBeSent(state)) {
    return unavailableStateTooltip();
  }
};

export const invitationSendQuestion = (state: string, email: string) =>
  state === 'project'
    ? translate('Are you sure you want to send the invitation to {email}?', {
        email,
      })
    : translate('Are you sure you want to resend the invitation to {email}?', {
        email,
      });

export const invitationSendSuccessMessage = (state: string) =>
  state === 'project'
    ? translate('Invitation has been sent.')
    : translate('Invitation has been sent again.');

export const invitationSendErrorMessage = (state: string) =>
  state === 'project'
    ? translate('Unable to send invitation.')
    : translate('Unable to resend invitation.');

/** Every selected invitation is still held, so this is a first send. */
export const multiInvitationIsFirstSend = (states: string[]) =>
  states.length > 0 && states.every((state) => state === 'project');

export const multiInvitationSendTitle = (states: string[]) =>
  multiInvitationIsFirstSend(states) ? translate('Send') : translate('Resend');

export const multiInvitationSendTooltip = (
  rows: { state: string; canManage: boolean }[],
) => {
  for (const row of rows) {
    if (!row.canManage) {
      return noPermissionTooltip();
    }
    if (!invitationCanBeSent(row.state)) {
      return unavailableStateTooltip();
    }
  }
  if (rows.some((row) => row.state === 'project')) {
    return translate(
      'Sends the selected invitations. One waiting for the project start is sent when the organization allows acceptance before that date, or once the date has arrived.',
    );
  }
  return translate('Resend all selected invitations.');
};
