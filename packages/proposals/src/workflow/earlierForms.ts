import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import { EarlierForm } from 'waldur-projects/question-editor';

import { stagePositions } from './stages';

type Step = Pick<CallWorkflowStep, 'uuid' | 'name' | 'order'> &
  Partial<
    Pick<
      CallWorkflowStep,
      | 'kind'
      | 'phase'
      | 'checklist'
      | 'is_enabled'
      | 'round_scoped'
      | 'parallel_with_previous'
      | 'input_steps'
      | 'contributor_source'
      | 'per_requested_offering'
      | 'contributors_lead_only'
      | 'max_contributions'
    >
  >;

const phaseOf = (step: Step) => step.phase ?? 'evaluation';
const sourceOf = (step: Step) => step.contributor_source || 'none';

/** One form counts at the step, or one per requested offering, rather than
 * one from each of several people. */
const givesOneAnswer = (step: Step) =>
  step.per_requested_offering ||
  sourceOf(step) === 'none' ||
  step.contributors_lead_only ||
  step.max_contributions === 1;

/** The forms the questions of `step`'s own form may read. */
const formsReadAt = (
  step: Step,
  steps: Step[],
  applicationForm?: string | null,
): EarlierForm[] => {
  // It runs for the round, not for one proposal.
  if (step.round_scoped) return [];
  const positions = stagePositions(steps);
  const stage = (item: Step) => positions.get(item.uuid).stage;
  const earlier = steps.filter(
    (item) =>
      item.checklist &&
      item.checklist !== step.checklist &&
      item.checklist !== applicationForm &&
      !item.round_scoped &&
      (phaseOf(item) === phaseOf(step)
        ? stage(item) < stage(step)
        : phaseOf(item) === 'evaluation'),
  );
  const forms = [...new Set(earlier.map((item) => item.checklist))].flatMap(
    (uuid): EarlierForm[] => {
      // Several steps on one form leave no telling which answer is meant,
      // unless one of them consolidates what the others' people wrote.
      const sources = earlier.filter(
        (item) => item.checklist === uuid && givesOneAnswer(item),
      );
      const inputs = sources.filter((item) =>
        step.input_steps?.includes(item.uuid),
      );
      const [input] = inputs;
      const prefills =
        inputs.length === 1 &&
        // One answer per offering starts only a form of the same offering.
        (!input.per_requested_offering || step.per_requested_offering) &&
        // The applicant does not read these steps' forms.
        !(
          step.kind === 'applicant_action' &&
          ['none', 'assigned_reviewers'].includes(sourceOf(input))
        );
      const conditions = sources.length === 1;
      return conditions || prefills
        ? [{ uuid, name: (input ?? sources[0]).name, conditions, prefills }]
        : [];
    },
  );
  return applicationForm && applicationForm !== step.checklist
    ? [
        {
          uuid: applicationForm,
          name: translate('Application form'),
          conditions: true,
          prefills: false,
        },
        ...forms,
      ]
    : forms;
};

/**
 * The forms filled in before `form` in the call's workflow whose answers its
 * questions may read, as the server allows them: for a form several steps
 * use, those each of these steps may read.
 */
export const earlierFormsOf = (
  form: string,
  steps: Step[],
  applicationForm?: string | null,
): EarlierForm[] => {
  // The application form comes before every step.
  if (form === applicationForm) return [];
  const enabled = steps.filter((step) => step.is_enabled !== false);
  const readers = enabled.filter((step) => step.checklist === form);
  // A step turned off is shown what it will be able to read.
  const reading = readers.length
    ? readers
    : steps.filter((step) => step.checklist === form);
  const [first, ...rest] = reading.map((step) =>
    formsReadAt(
      step,
      enabled.includes(step) ? enabled : [...enabled, step],
      applicationForm,
    ),
  );
  return (first ?? []).flatMap((item) => {
    const everywhere = rest.map((forms) =>
      forms.find((other) => other.uuid === item.uuid),
    );
    const conditions =
      item.conditions && everywhere.every((other) => other?.conditions);
    const prefills =
      item.prefills && everywhere.every((other) => other?.prefills);
    return conditions || prefills ? [{ ...item, conditions, prefills }] : [];
  });
};
