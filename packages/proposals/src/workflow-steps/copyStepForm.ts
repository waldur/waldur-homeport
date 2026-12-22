import { proposalProtectedCallsWorkflowStepsStartForm } from 'waldur-js-client';

import { OfferedStepForm } from './stepForm';

/**
 * Gives a saved step a copy of a shared form. ``replacing`` is the step's
 * form as the dialog showed it, null for none: the server refuses the copy
 * when the step has another by then. Resolves to the refusal, if any, so the
 * caller can say the step was saved without its form.
 */
export const copyFormToStep = (
  callUuid: string,
  stepUuid: string,
  form: OfferedStepForm,
  replacing: string | null,
): Promise<unknown> =>
  proposalProtectedCallsWorkflowStepsStartForm({
    path: { uuid: callUuid, obj_uuid: stepUuid },
    body: {
      source: 'template',
      checklist: form.uuid,
      name: form.name,
      replace: replacing !== null,
      replacing,
    },
  }).then(
    () => undefined,
    (error) => error,
  );
