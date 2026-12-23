import { StepContribution } from 'waldur-js-client';

import { required } from '@/core/validators';
import { translate } from '@/i18n';

/** Whether its due date can be moved: while it is open, and only past a
 *  deadline its step has. */
export const hasDeadlineToExtend = (
  contribution: Pick<StepContribution, 'status' | 'step_deadline'>,
) =>
  ['pending', 'accepted'].includes(contribution.status) &&
  Boolean(contribution.step_deadline);

/** The new deadline is in the future and later than the step's own. */
export const validateNewDeadline =
  (stepDeadline: string | undefined) => (value: string | null | undefined) => {
    if (!value) return required(value);
    if (new Date(value) <= new Date()) {
      return translate('New deadline must be in the future.');
    }
    if (stepDeadline && new Date(value) <= new Date(stepDeadline)) {
      return translate('New deadline must be later than the step deadline.');
    }
    return undefined;
  };
