import { translate } from 'waldur-i18n-runtime';
import { OutcomeEnum } from 'waldur-js-client';
import { BadgeVariant } from 'waldur-ui';

/**
 * How a decision held for the round's publication reads to the call team.
 * The outcome is recorded on the allocation decision step; the applicant
 * still sees the proposal as being evaluated.
 */
export const heldDecisionLabel = (
  outcome: OutcomeEnum | string | null | undefined,
): string => {
  switch (outcome) {
    case 'approved':
      return translate('Awarded (tentative)');
    case 'declined':
    case 'rejected':
      return translate('Not awarded (tentative)');
    case 'expired':
      return translate('Decision lapsed (tentative)');
    default:
      return translate('Decision held');
  }
};

export const heldDecisionVariant = (
  outcome: OutcomeEnum | string | null | undefined,
): BadgeVariant => {
  switch (outcome) {
    case 'approved':
      return 'primary';
    case 'declined':
    case 'rejected':
      return 'danger';
    default:
      return 'warning';
  }
};
