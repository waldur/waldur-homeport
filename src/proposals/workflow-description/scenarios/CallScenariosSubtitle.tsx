import { FC } from 'react';
import { CallWorkflowScenarios } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';

import { coverageText, scenarioOutcome } from './checks';

/** Whether the scenarios table starts the panel: the call has saved
 * scenarios to list. */
export const listsCallScenarios = (data?: CallWorkflowScenarios) =>
  Boolean(data?.template && data.scenarios.length);

/** Why the last run kept no results, once it has finished. */
export const lastRunError = (data?: CallWorkflowScenarios) =>
  data?.status !== 'running' ? data?.error : null;

/**
 * The Scenarios panel's subtitle: where the scenarios come from,
 * that nothing is sent or kept and, on a line of its own, when they last
 * ran, with the overall result; what no scenario reaches is an alert.
 */
export const CallScenariosSubtitle: FC<{ data?: CallWorkflowScenarios }> = ({
  data,
}) => {
  if (!data?.template) {
    return <>{translate('Saved paths the workflow must keep passing.')}</>;
  }
  const totals = data.checked_at ? data.totals : null;
  const status =
    data.status === 'running'
      ? translate('Running now.')
      : totals?.total
        ? `${[
            translate('Checked {when}, version {version}', {
              when: formatDateTime(data.checked_at),
              version: data.version ?? '—',
            }),
            scenarioOutcome(totals).label,
            !coverageText(data.coverage, new Map()).length &&
              translate('every step reached'),
          ]
            .filter(Boolean)
            .join(' · ')}.`
        : translate('Not run yet.');
  return (
    <>
      {translate(
        'Dry runs from the template {name}: nothing is sent or kept.',
        {
          name: data.template.name,
        },
      )}
      <span className="block">{status}</span>
    </>
  );
};
