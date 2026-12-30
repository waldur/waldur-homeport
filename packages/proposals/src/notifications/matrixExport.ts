import { translate } from 'waldur-i18n-runtime';
import { WorkflowDescription, WorkflowDescriptionRule } from 'waldur-js-client';

import { recipientLabel, triggerLabel } from './labels';

const yesNo = (value: boolean) => (value ? translate('Yes') : translate('No'));

/** A line of the notification matrix: one event of one step, with the
 * rules that mail someone on it. */
export interface NotificationMatrixRow {
  id: string;
  stepKey: string;
  stepName: string;
  stepEnabled: boolean;
  /** The first of its step's events. */
  opensStep: boolean;
  trigger: string;
  daysBefore: number | null;
  rules: WorkflowDescriptionRule[];
}

export const notificationMatrixRows = (
  description: Pick<WorkflowDescription, 'steps'>,
  hideDisabled = false,
): NotificationMatrixRow[] => {
  const result: NotificationMatrixRow[] = [];
  for (const step of description.steps) {
    if (hideDisabled && !step.enabled) continue;
    const byEvent = new Map<string, NotificationMatrixRow>();
    for (const rule of step.notifications) {
      const id = `${step.key}:${rule.trigger}:${rule.days_before ?? ''}`;
      if (!byEvent.has(id)) {
        byEvent.set(id, {
          id,
          stepKey: step.key,
          stepName: step.name,
          stepEnabled: step.enabled,
          opensStep: byEvent.size === 0,
          trigger: rule.trigger,
          daysBefore: rule.days_before,
          rules: [],
        });
      }
      byEvent.get(id)!.rules.push(rule);
    }
    result.push(...byEvent.values());
  }
  return result;
};

/** The notification matrix's Export: one line per rule, not per event. */
export const notificationMatrixExportFields = () => [
  translate('Step'),
  translate('Step enabled'),
  translate('Event'),
  translate('Recipient'),
  translate('Proposal role'),
  translate('Enabled'),
  translate('Customized'),
  translate('Resolves to'),
];

/** Who gets which mail, and whether the rule is on and worded for this
 * call. */
export const notificationMatrixExportRows = (
  rows: NotificationMatrixRow[],
): string[][] =>
  rows.flatMap((row) =>
    row.rules.map((rule) => [
      row.stepName,
      yesNo(row.stepEnabled),
      triggerLabel(rule.trigger, rule.days_before),
      recipientLabel(rule.recipient),
      rule.proposal_role ?? '',
      yesNo(rule.enabled),
      yesNo(rule.customised),
      rule.actors.join(', '),
    ]),
  );
