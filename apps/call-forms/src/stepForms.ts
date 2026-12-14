import { translate } from 'waldur-i18n-runtime';

import { CallStep, EditableCall } from './queries';

/** The other places of the call that use the step's form. */
export const otherUses = (
  call: EditableCall,
  step: CallStep,
  steps: CallStep[],
): string[] => [
  ...(call.compliance_checklist === step.checklist
    ? [translate('the application form')]
    : []),
  ...steps
    .filter(
      (other) => other.uuid !== step.uuid && other.checklist === step.checklist,
    )
    .map((other) => other.name),
];
