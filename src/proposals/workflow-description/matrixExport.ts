import { WorkflowDescription, WorkflowDescriptionStep } from 'waldur-js-client';

import { translate } from '@/i18n';

import { triggerLabel } from './mail/labels';
import { actorTitle, applicantLabelText } from './summary';

const yesNo = (value: boolean) => (value ? translate('Yes') : translate('No'));

/** The role matrix's Export: one line per step and role, not per step. */
export const roleMatrixExportFields = () => [
  translate('Step'),
  translate('Step enabled'),
  translate('Role'),
  translate('Sees the step'),
  translate('Reads its outputs'),
  translate('Contributes'),
  translate('Completes'),
  translate('Notified'),
  translate('Notified on'),
  translate('Applicant label'),
];

/** The five flags, the notifying triggers and, for the applicant, the label
 * their tracker shows -- for the roles in `actorKeys`, or every role. */
export const roleMatrixExportRows = (
  steps: WorkflowDescriptionStep[],
  description: WorkflowDescription,
  actorKeys?: string[],
): string[][] => {
  const actors = new Map(description.actors.map((a) => [a.key, a]));
  return steps.flatMap((step) =>
    step.roles
      .filter((cell) => !actorKeys || actorKeys.includes(cell.actor))
      .map((cell) => {
        const actor = actors.get(cell.actor);
        return [
          step.name,
          yesNo(step.enabled),
          actor ? actorTitle(actor) : cell.actor,
          yesNo(cell.sees.value),
          yesNo(cell.reads_outputs.value),
          yesNo(cell.contributes.value),
          yesNo(cell.completes.value),
          yesNo(cell.notified.value),
          cell.notified.triggers
            .map((t) => triggerLabel(t.trigger, t.days_before))
            .join(', '),
          cell.actor === 'applicant'
            ? applicantLabelText(step.applicant.label_kind, step.name)
            : '',
        ];
      }),
  );
};
