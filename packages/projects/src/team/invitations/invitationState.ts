import { translate } from 'waldur-i18n-runtime';

const INVITATION_STATE_LABELS: Record<string, () => string> = {
  requested: () => translate('Requested'),
  rejected: () => translate('Rejected'),
  pending: () => translate('Pending'),
  project: () => translate('Pending project start'),
  canceled: () => translate('Canceled'),
  expired: () => translate('Expired'),
  accepted: () => translate('Accepted'),
};

/** Where an invitation stands, in words. */
export const formatInvitationState = (state: string): string =>
  INVITATION_STATE_LABELS[state]?.() ?? state;
