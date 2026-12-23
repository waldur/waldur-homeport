import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { AlertItem } from 'waldur-ui';

import {
  ChecklistStep,
  hasUnsavedPrefill,
  stepChecklistQuery,
} from './StepChecklistForm';

/**
 * Where a step or a contribution is submitted apart from its form: says that
 * the form shows answers taken from an earlier step that are not saved, as
 * they would be left out.
 */
export const UnsavedPrefillWarning: FC<{
  proposalUuid: string;
  step: ChecklistStep;
  contributionUuid?: string;
}> = ({ proposalUuid, step, contributionUuid }) => {
  // As the form on the page read it: the cache shares it.
  const { data } = useQuery({
    ...stepChecklistQuery(proposalUuid, step, contributionUuid),
    enabled: Boolean(step.checklist_status?.has_checklist),
  });
  return hasUnsavedPrefill(data?.questions) ? (
    <AlertItem
      variant="warning"
      type="floating"
      className="mb-4"
      title={translate('The form is not saved')}
      body={translate(
        'It shows answers filled in from an earlier step. To keep them, close this dialog and save the form first.',
      )}
      data-testid="unsaved-prefill"
    />
  ) : null;
};
