import { translate } from 'waldur-i18n-runtime';

/**
 * How a call takes up a form the portal or its organization shares: a copy
 * of its own, which its managers edit, or the original, which only staff
 * edit and whose changes reach every call using it.
 */
export type FormUse = 'copy' | 'original';

export const formUseOptions = () => [
  {
    value: 'copy' as const,
    label: translate('Make a copy for this call'),
    description: translate(
      "You can edit the questions. Later changes to the original won't affect this call.",
    ),
  },
  {
    value: 'original' as const,
    label: translate('Use the original'),
    description: translate(
      'Only staff can edit the questions, and their changes also apply to this call.',
    ),
  },
];

/** A call as far as its application form goes. */
export interface CallWithForm {
  compliance_checklist?: string | null;
  compliance_checklist_name?: string | null;
  compliance_checklist_shared?: boolean | null;
}

/** A workflow step as far as its form goes. */
export interface StepWithForm {
  uuid: string;
  name: string;
  checklist?: string | null;
  checklist_name?: string | null;
  checklist_shared?: boolean | null;
}

/** The other places of the call that use the step's form. */
export const otherUses = (
  call: CallWithForm,
  step: StepWithForm,
  steps: StepWithForm[],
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

/** The steps of the call that use its application form too. */
export const stepsUsingApplicationForm = (
  call: CallWithForm,
  steps: StepWithForm[],
): string[] =>
  call.compliance_checklist
    ? steps
        .filter((step) => step.checklist === call.compliance_checklist)
        .map((step) => step.name)
    : [];

/**
 * What becomes of the call's application form when another one replaces it.
 * ``steps`` is undefined while the call's steps are not loaded.
 */
export const replacedFormMessage = (
  call: CallWithForm,
  steps: StepWithForm[] | undefined,
) => {
  const form = call.compliance_checklist_name;
  if (call.compliance_checklist_shared) {
    return translate(
      'This call stops using {form}. It stays available to the other calls and the portal.',
      { form },
    );
  }
  if (!steps) {
    return translate(
      '{form} belongs to this call only. It is deleted with its questions, unless a step of the call uses it too.',
      { form },
    );
  }
  const uses = stepsUsingApplicationForm(call, steps);
  if (uses.length) {
    return translate(
      'The application stops using {form}. It stays on: {uses}.',
      { form, uses: uses.join(', ') },
    );
  }
  return translate(
    '{form} belongs to this call only, so it is deleted with its questions.',
    { form },
  );
};

/** What becomes of the step's form when another one replaces it. */
export const replacedStepFormMessage = (
  call: CallWithForm,
  step: StepWithForm,
  steps: StepWithForm[],
) => {
  const form = step.checklist_name;
  if (step.checklist_shared) {
    return translate(
      'This step stops using {form}. It stays available to the other calls and the portal.',
      { form },
    );
  }
  const uses = otherUses(call, step, steps);
  if (uses.length) {
    return translate('This step stops using {form}. It stays on: {uses}.', {
      form,
      uses: uses.join(', '),
    });
  }
  return translate(
    '{form} belongs to this step only. It is deleted with its questions, unless someone has already filled it in.',
    { form },
  );
};
