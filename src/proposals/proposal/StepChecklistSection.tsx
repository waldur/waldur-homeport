import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FORM_ERROR } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { FC, ReactNode, useMemo, useRef, useState } from 'react';
import { Form } from 'react-final-form';
import {
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsSubmitStepChecklistAnswers,
  proposalProposalsUploadStepChecklistAnswerFile,
} from 'waldur-js-client';

import {
  AnswerFileUploadContext,
  AnswerFileUploader,
  ChecklistQuestionList,
  getDependencyCheck,
  getVisibleQuestions,
  uploadingFilesReason,
  usePendingUploads,
} from 'waldur-projects';
import { AccordionCard, AlertItem } from 'waldur-ui';

import { formDataOptions } from '@/core/api';
import { SHORT_STALE_TIME } from '@/core/constants';
import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SubmitButton } from '@/form';
import { NavigationBlocker } from '@/form/NavigationBlocker';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';
import { useNotify } from '@/store/notify';

import { useConfirmApplicantChange } from './actingForApplicant';
import { toAnswerFileUploader } from './answerFileUploader';
import { ComplianceStatusBadge } from './ComplianceStatusBadge';
import { proposalContributionsKey } from './contributions/queries';
import { ChecklistQuestionInput } from './create/ChecklistQuestionInput';
import {
  extractComplianceAnswers,
  withAutofillValues,
} from './create/complianceUtils';
import { sectionOpenProps, useSectionOpenState } from './sectionOpen';

const complianceFieldName = (question: { uuid: string }) =>
  `compliance_${question.uuid}`;

const ChecklistFrame: FC<{
  embedded?: boolean;
  title: string;
  badge: ReactNode;
  children: ReactNode;
}> = ({ embedded, title, badge, children }) => {
  const openState = useSectionOpenState();
  return embedded ? (
    <div className="mt-3">
      <div className="flex justify-between items-center mb-3">
        <h5 className="mb-0">{title}</h5>
        {badge}
      </div>
      {children}
    </div>
  ) : (
    <AccordionCard
      id="step-checklist"
      {...sectionOpenProps(openState, 'step-checklist', false)}
      title={title}
      subtitle={translate(
        'Questions for the current workflow step. Additional questions may appear based on answers.',
      )}
      actions={badge}
    >
      {children}
    </AccordionCard>
  );
};

/**
 * The visible questions of a checklist as form fields named
 * `compliance_<question uuid>`, read-only unless ``canEdit``: shared by a
 * step's checklist and a round report's form. A file picked is sent to the
 * checklist's upload (`uploadFile`) at once, where it has one.
 */
export const ChecklistQuestions: FC<{
  questions: any[];
  values: Record<string, unknown> | undefined;
  canEdit: boolean;
  uploadFile?: AnswerFileUploader;
}> = ({ questions, values, canEdit, uploadFile }) => {
  const meetsDependencies = getDependencyCheck(
    questions,
    complianceFieldName,
    values || {},
  );
  return (
    <AnswerFileUploadContext.Provider value={uploadFile ?? null}>
      <ChecklistQuestionList
        questions={getVisibleQuestions(
          questions,
          complianceFieldName,
          values || {},
        )}
        renderQuestion={(question) => (
          <ChecklistQuestionInput
            question={question}
            name={`compliance_${question.uuid}`}
            disabled={!canEdit}
            meetsDependencies={meetsDependencies}
          />
        )}
      />
    </AnswerFileUploadContext.Provider>
  );
};

/** The form's values seeded from the answers already recorded. */
export const checklistInitialValues = (questions: any[]) => {
  const values: Record<string, unknown> = {};
  for (const q of questions) {
    const existing: any = q.existing_answer?.answer_data;
    if (existing === undefined || existing === null) continue;
    // As the API keeps it, a single select's `[uuid]` too: the question
    // field holds it that way.
    values[`compliance_${q.uuid}`] = existing;
  }
  return values;
};

const errorMessages = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(errorMessages)
      : value && typeof value === 'object'
        ? Object.values(value).flatMap(errorMessages)
        : [];

/**
 * A refused save as the form's submit errors. The backend checks the answers
 * in the order they were sent and answers with one entry per answer, so each
 * message goes under its own question; anything else is about the form as a
 * whole and is shown under it.
 */
export const answerSubmitErrors = (
  error: unknown,
  answers: ReadonlyArray<{ question_uuid: string }>,
  /** Whether the form shows a field; a message for one it hides goes above. */
  isShown: (field: string) => boolean = () => true,
): Record<string, string> => {
  const body = getErrorBody(error);
  const errors: Record<string, string> = {};
  const general: string[] = [];
  // One entry per answer sent; a list of bare messages is about the whole.
  if (Array.isArray(body) && !body.every((item) => typeof item === 'string')) {
    body.forEach((item, index) => {
      const messages = errorMessages(item);
      const answer = answers[index];
      if (!messages.length) return;
      const field =
        answer && complianceFieldName({ uuid: answer.question_uuid });
      if (field && isShown(field)) {
        errors[field] = messages.join(' ');
      } else {
        general.push(...messages);
      }
    });
  } else if (body) {
    general.push(...errorMessages(body));
  }
  errors[FORM_ERROR] = general.length
    ? general.join(' ')
    : Object.keys(errors).length
      ? translate('The answers were not saved: correct the answers marked.')
      : translate('Unable to save checklist answers.');
  return errors;
};

/** What a caller's own actions get to submit the step with the form. */
export interface StepChecklistActions {
  /**
   * Saves the form's answers, and then, only if they were saved, runs
   * ``then``. An invalid or refused answer stops it and is shown on the form.
   */
  saveThen(then: () => Promise<unknown>): Promise<void>;
  /** Whether a save, or what follows it, is under way. */
  submitting: boolean;
}

/** Asks before leaving the page the form is on with answers not saved. */
const UnsavedAnswersBlocker: FC = () => {
  const { state } = useCurrentStateAndParams();
  return state?.name ? (
    <NavigationBlocker exiting={state.name} warnOnUnload />
  ) : null;
};

interface StepChecklistSectionProps {
  proposal: Proposal;
  /** The workflow_states row for the step whose checklist is shown. */
  step: {
    step: string;
    call_step_uuid?: string;
    checklist_status?: any;
    step_name?: string;
    kind?: string;
    completer?: string;
  };
  /** Whether the current user may answer (backend is the final authority). */
  canEdit: boolean;
  refetch?: () => void;
  /**
   * The contribution whose answers are shown and saved; the caller's own
   * contribution to the step when left out.
   */
  contributionUuid?: string;
  /** Rendered inside a contribution's card rather than as a card of its own. */
  embedded?: boolean;
  /**
   * The caller's actions next to Save answers, such as submitting the step:
   * they save the form's answers first. Rendered even when there is no form
   * to save.
   */
  renderActions?(actions: StepChecklistActions): ReactNode;
  /** Ask before leaving the page with answers not saved. */
  guardUnsaved?: boolean;
}

export const stepChecklistKey = (
  proposalUuid: string,
  stepKey: string,
  contributionUuid?: string,
) =>
  ['ProposalStepChecklist', proposalUuid, stepKey, contributionUuid] as const;

type ChecklistStep = StepChecklistSectionProps['step'];

// The call step by uuid where the row carries it; its key otherwise.
const stepChecklistParams = (
  step: ChecklistStep,
  contributionUuid?: string,
) => ({
  ...(step.call_step_uuid
    ? { step_uuid: step.call_step_uuid }
    : { step: step.step }),
  ...(contributionUuid ? { contribution_uuid: contributionUuid } : {}),
});

/** The step's checklist as the section reads it; shared with the page rail. */
export const stepChecklistQuery = (
  proposalUuid: string,
  step: ChecklistStep,
  contributionUuid?: string,
) => ({
  queryKey: stepChecklistKey(
    proposalUuid,
    step.call_step_uuid ?? step.step,
    contributionUuid,
  ),
  queryFn: () =>
    proposalProposalsStepChecklistRetrieve({
      path: { uuid: proposalUuid },
      query: {
        ...stepChecklistParams(step, contributionUuid),
        include_all: 'true',
      },
    }).then((response) => response.data),
  refetchOnWindowFocus: false,
  staleTime: SHORT_STALE_TIME,
});

/**
 * Whether the checklist card is on the page: while it loads, and once it has
 * questions. A refused or empty checklist shows nothing.
 */
export const showsStepChecklist = ({
  data,
  isLoading,
  error,
}: {
  data?: { questions?: unknown[] };
  isLoading: boolean;
  error: unknown;
}) => isLoading || (!error && Boolean(data?.questions?.length));

// Renders the checklist attached to a workflow step on the proposal detail.
// The responsible role fills it while the step is active (canEdit); everyone
// else — and everyone after completion — sees it read-only. Reuses the generic
// checklist question rendering so it matches the submission compliance form.
export const StepChecklistSection: FC<StepChecklistSectionProps> = ({
  proposal,
  step,
  canEdit,
  refetch,
  contributionUuid,
  embedded,
  renderActions,
  guardUnsaved,
}) => {
  const { showSuccess } = useNotify();
  const stepQuery = stepChecklistParams(step, contributionUuid);
  const checklistQuery = stepChecklistQuery(
    proposal.uuid,
    step,
    contributionUuid,
  );
  const { queryKey } = checklistQuery;
  const { data: checklistData, isLoading, error } = useQuery(checklistQuery);

  const questions = checklistData?.questions ?? [];

  // Badge reads live completion data from the fetched checklist (is_completed /
  // completion_percentage). The workflow_states `checklist_status` uses
  // different field names (checklist_completed / unanswered_required_count), so
  // feeding it straight to ComplianceStatusBadge left it stuck at "0% complete".
  const badgeStatus = useMemo(() => {
    if (checklistData?.completion) {
      return {
        has_checklist: true,
        is_completed: checklistData.completion.is_completed,
        completion_percentage: checklistData.completion.completion_percentage,
      };
    }
    if (step.checklist_status?.has_checklist) {
      return {
        has_checklist: true,
        is_completed: false,
        completion_percentage: 0,
      };
    }
    return null;
  }, [checklistData, step.checklist_status]);

  // Seed the form from any answers already recorded for this step's checklist.
  const initialValues = useMemo(
    () => checklistInitialValues(questions),
    [questions],
  );
  // Only the person filling in the form gets their profile values: a reader
  // would see their own in someone else's form. The backend sends a value
  // only to the contribution's own filler, so a call manager editing it
  // gets none.
  const formInitialValues = useMemo(
    () =>
      canEdit ? withAutofillValues(questions, initialValues) : initialValues,
    [canEdit, questions, initialValues],
  );

  const answerFileUploader = useMemo(
    () =>
      toAnswerFileUploader((body) =>
        proposalProposalsUploadStepChecklistAnswerFile({
          path: { uuid: proposal.uuid },
          query: stepChecklistParams(step, contributionUuid),
          body,
          ...formDataOptions,
        }),
      ),
    [proposal.uuid, step, contributionUuid],
  );
  // Saving waits for a file still uploading.
  const { upload: uploadFile, uploading } =
    usePendingUploads(answerFileUploader);

  const submitAnswers = useManagedMutation<
    any,
    any,
    ReturnType<typeof extractComplianceAnswers>
  >({
    mutationFn: (answers) =>
      proposalProposalsSubmitStepChecklistAnswers({
        path: { uuid: proposal.uuid },
        query: stepQuery,
        body: answers,
      }),
    // A refused save is shown on the form, not in a toast.
    refetch,
    invalidateQueries: [
      { queryKey },
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
      { queryKey: proposalContributionsKey(proposal.uuid) },
    ],
    // Inside a contribution's card the form sits on the page, not in a dialog.
    closeModal: !embedded,
  });

  // The answers of an applicant's step, given by someone else.
  const confirmChange = useConfirmApplicantChange(proposal);
  const applicantStep =
    step.kind === 'applicant_action' || step.completer === 'applicant';
  // What runs once the answers are saved, when a caller's action rather
  // than Save answers submitted the form. Read as the submit starts, so a
  // later Save answers never runs it.
  const afterSave = useRef<(() => Promise<unknown>) | null>(null);
  const [following, setFollowing] = useState(false);
  const submit = async (values: Record<string, unknown>) => {
    const then = afterSave.current;
    afterSave.current = null;
    if (applicantStep) {
      const confirmed = await confirmChange(
        translate("Answer the applicant's checklist for {step}.", {
          step: step.step_name,
        }),
      );
      if (!confirmed) return;
    }
    const answers = extractComplianceAnswers(values, { questions });
    try {
      await submitAnswers.mutateAsync(answers);
    } catch (saveError) {
      const shown = new Set(
        getVisibleQuestions(questions, complianceFieldName, values).map(
          complianceFieldName,
        ),
      );
      return answerSubmitErrors(saveError, answers, (field) =>
        shown.has(field),
      );
    }
    if (!then) {
      showSuccess(translate('Checklist answers saved.'));
      return;
    }
    setFollowing(true);
    try {
      // The answers are saved whatever happens next; what follows reports
      // its own failure.
      await then();
    } catch {
      /* reported by the action itself */
    } finally {
      setFollowing(false);
    }
  };

  // Without a form to save, the caller's actions run as they are.
  const withoutForm: StepChecklistActions = {
    saveThen: async (then) => {
      await then().catch(() => undefined);
    },
    submitting: false,
  };

  if (isLoading) {
    return embedded ? (
      <LoadingSpinner />
    ) : (
      <AccordionCard id="step-checklist" title={translate('Checklist')}>
        <LoadingSpinner />
      </AccordionCard>
    );
  }
  if (!showsStepChecklist({ data: checklistData, isLoading, error })) {
    return renderActions ? <>{renderActions(withoutForm)}</> : null;
  }

  return (
    <Form
      onSubmit={submit}
      initialValues={formInitialValues}
      mutators={{ ...arrayMutators }}
    >
      {({ handleSubmit, values, form, submitting, submitError }) => (
        // The answers are checked by the form, not the browser: a URL, email
        // or year input would otherwise cancel the submit on its own rules.
        <form onSubmit={handleSubmit} noValidate>
          {guardUnsaved && canEdit && <UnsavedAnswersBlocker />}
          <ChecklistFrame
            embedded={embedded}
            title={
              step.checklist_status?.checklist_name || translate('Checklist')
            }
            badge={<ComplianceStatusBadge status={badgeStatus} />}
          >
            <ChecklistQuestions
              questions={questions}
              values={values}
              canEdit={canEdit}
              uploadFile={uploadFile}
            />
            {submitError && (
              <AlertItem
                variant="error"
                type="floating"
                className="mt-3"
                title={submitError}
              />
            )}
            {(canEdit || renderActions) && (
              <div className="flex justify-end gap-2.5 mt-3">
                {canEdit && (
                  <SubmitButton
                    submitting={submitAnswers.isPending && !following}
                    disabled={following || uploading}
                    disabledReason={
                      uploading ? uploadingFilesReason() : undefined
                    }
                    // The caller's own action is the primary one.
                    variant={renderActions ? 'tertiary' : 'primary'}
                    label={
                      embedded
                        ? translate('Save answers')
                        : translate('Submit answers')
                    }
                  />
                )}
                {renderActions?.(
                  canEdit
                    ? {
                        saveThen: async (then) => {
                          afterSave.current = then;
                          try {
                            await form.submit();
                          } finally {
                            afterSave.current = null;
                          }
                        },
                        submitting: submitting || following,
                      }
                    : withoutForm,
                )}
              </div>
            )}
          </ChecklistFrame>
        </form>
      )}
    </Form>
  );
};
