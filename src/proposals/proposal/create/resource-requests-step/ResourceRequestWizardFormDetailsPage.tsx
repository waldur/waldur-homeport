import { FunctionComponent, useMemo } from 'react';
import { useFormState } from 'react-final-form';

import { FormText } from 'waldur-ui';
import { WizardForm, WizardFormStepProps } from 'waldur-wizard';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { ChecklistQuestions } from '@/proposals/proposal/StepChecklistSection';

import { missingRequestAnswers } from './requestAnswers';

/** Why the request cannot be saved yet, for the disabled button. */
export const missingAnswersReason = (
  missing: ReadonlyArray<{ description?: string; invalid?: boolean }>,
) =>
  missing.length
    ? translate('Answer the required questions: {questions}', {
        questions: missing
          .map((question) => question.description)
          .filter(Boolean)
          .join(', '),
      })
    : undefined;

/**
 * The questions the call offering asks of each request, answered with it:
 * the same questions, inputs and dependency rules as the proposal's
 * compliance step (`data.requestChecklist`, every question with its saved
 * answer if any). The request is saved only once the required ones shown
 * are answered.
 */
export const ResourceRequestWizardFormDetailsPage: FunctionComponent<
  WizardFormStepProps
> = (props) => {
  const { values, hasValidationErrors } = useFormState({
    subscription: { values: true, hasValidationErrors: true },
  });
  const checklist = props.data?.requestChecklist;
  const questions = useMemo(() => checklist?.questions ?? [], [checklist]);
  const missing = useMemo(
    () => missingRequestAnswers(questions, values),
    [questions, values],
  );
  const loading = props.data?.loadingChecklist;
  const error = props.data?.checklistError;

  return (
    <WizardForm
      {...props}
      // A refused save is shown under its answers and must not lock the
      // button: changing an answer does not clear the refusal, and saving
      // again is how the applicant retries.
      invalid={hasValidationErrors}
      submitDisabled={Boolean(loading || error || missing.length)}
      submitTooltip={
        loading || error
          ? translate('The questions of the request are not loaded.')
          : missingAnswersReason(missing)
      }
    >
      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadingErred
          message={translate('Unable to load the questions of the request.')}
          loadData={props.data?.reloadChecklist}
        />
      ) : questions.length ? (
        <ChecklistQuestions questions={questions} values={values} canEdit />
      ) : (
        <FormText as="p" variant="muted">
          {translate('This offering asks no questions of a request.')}
        </FormText>
      )}
    </WizardForm>
  );
};
