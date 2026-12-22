import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowCheck } from 'waldur-js-client';
import { AlertItem, cn } from 'waldur-ui';

import { summaryText } from './findings';

/**
 * The workflow check in one line, over the steps: how many errors and
 * warnings, and the way to the page listing them (`action`). A clean check
 * shows nothing, so the alert only appears when there is something to fix.
 */
export const WorkflowCheckSummary: FC<{
  check: WorkflowCheck;
  /** Opens the findings: the portal's Validation tab, the app's Checks. */
  action?: ReactNode;
  className?: string;
}> = ({ check, action, className }) => {
  const summary = summaryText(check.summary);
  if (!summary) {
    return null;
  }
  return (
    <AlertItem
      variant={check.summary.error ? 'error' : 'warning'}
      type="floating"
      // White, like the cards on this grey page.
      className={cn('bg-primary', className)}
      data-testid="workflow-check-summary"
      title={
        check.can_activate
          ? translate('Workflow check: {summary}; none blocks activation.', {
              summary,
            })
          : translate('Workflow check: {summary}.', { summary })
      }
      actions={action}
    />
  );
};
