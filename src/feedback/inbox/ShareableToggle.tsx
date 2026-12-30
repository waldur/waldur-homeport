import { FC, useEffect, useState } from 'react';
import { feedbackReportsPartialUpdate } from 'waldur-js-client';

import { Switch } from 'waldur-ui';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { FeedbackReport } from '../types';

/**
 * Pixels cannot be anonymised, so a screenshot leaves the deployment in an
 * export only once someone has looked at it and marked it as OK to share.
 */
export const ShareableToggle: FC<{
  row: FeedbackReport;
  refetch: () => void;
}> = ({ row, refetch }) => {
  // What was saved, shown until the table's refetch brings the row back.
  const [checked, setChecked] = useState(Boolean(row.screenshot_shareable));
  useEffect(
    () => setChecked(Boolean(row.screenshot_shareable)),
    [row.screenshot_shareable],
  );
  const mutation = useManagedMutation({
    mutationFn: (screenshot_shareable: boolean) =>
      feedbackReportsPartialUpdate({
        path: { uuid: row.uuid },
        body: { screenshot_shareable },
      }),
    onSuccess: (_, value) => setChecked(value),
    refetch,
    closeModal: false,
    successMessage: translate('Feedback has been updated.'),
    errorMessage: translate('Unable to update feedback.'),
  });
  return (
    <Switch
      checked={checked}
      onCheckedChange={(checked) => mutation.mutate(checked)}
      disabled={mutation.isPending}
      size="sm"
      label={translate('OK to share')}
      description={translate(
        'Exports include only screenshots marked so. Check that it shows no personal data first.',
      )}
    />
  );
};
