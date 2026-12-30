import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FORM_ERROR, FormApi } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { FC, ReactNode, useMemo, useRef, useState } from 'react';
import { Form } from 'react-final-form';
import { formDataOptions } from 'waldur-api-client';
import { getErrorBody } from 'waldur-auth-core';
import { SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsSubmitStepChecklistAnswers,
  proposalProposalsUploadStepChecklistAnswerFile,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  AnswerFileUploadContext,
  AnswerFileUploader,
  ChecklistQuestionInput,
  ChecklistQuestionList,
  getDependencyCheck,
  getVisibleQuestions,
  uploadingFilesReason,
  usePendingUploads,
} from 'waldur-projects';
import { useManagedMutation } from 'waldur-shell';
import { AlertItem, BaseButton, LoadingSpinner } from 'waldur-ui';

import { proposalContributionsKey } from '../contributions/queries';
import { proposalWorkflowStatesKey } from '../workflow/queries';

import { toAnswerFileUploader } from './answerFileUploader';
import {
  answerErrors,
  clearedFillIns,
  complianceFieldName,
  extractComplianceAnswers,
  getMissingComplianceAnswers,
  withAutofillValues,
  withoutUnseenPrefills,
} from './answers';

/** How long a step's form, once read, is taken as current. */
const CHECKLIST_STALE_TIME = 60 * 1000;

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
  /** What is remarked about single questions, by question, below each. */
  notes?: Record<string, string>;
}> = ({ questions, values, canEdit, uploadFile, notes }) => {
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
          <>
            <ChecklistQuestionInput
              question={question}
              name={complianceFieldName(question)}
              disabled={!canEdit}
              meetsDependencies={meetsDependencies}
            />
            {notes?.[question.uuid] && (
              <AlertItem
                variant="warning"
                className="mb-5"
                title={translate('Comment on this question')}
                body={
                  <span className="whitespace-pre-line">
                    {notes[question.uuid]}
                  </span>
                }
                data-testid="question-note"
              />
            )}
          </>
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
    values[complianceFieldName(q)] = existing;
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
 * The entries of a refusal about the answers one by one, by the position of
 * the answer sent: DRF lists one per answer, or (a ListSerializer since 3.15)
 * keys them by position, `{"0": {...}}`, for the refused ones only. Null for
 * any other body: a list of bare messages, `{detail: ...}`.
 */
const answerEntries = (body: unknown): Array<[number, unknown]> | null => {
  if (Array.isArray(body)) {
    return body.every((item) => typeof item === 'string')
      ? null
      : body.map((item, index) => [index, item]);
  }
  if (!body || typeof body !== 'object') return null;
  const entries = Object.entries(body);
  return entries.length && entries.every(([key]) => /^\d+$/.test(key))
    ? entries.map(([key, item]) => [Number(key), item])
    : null;
};

/**
 * A refused save as the form's submit errors. The backend checks the answers
 * in the order they were sent and answers with an entry per answer, by its
 * position in what was sent, so each message goes under its own question;
 * anything else is about the form as a whole and is shown under it.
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
  const entries = answerEntries(body);
  if (entries) {
    entries.forEach(([index, item]) => {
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

/** A question that stands in the way of submitting the form. */
export interface MissingAnswer {
  uuid: string;
  description?: string | null;
  /** Answered, but the answer is refused; otherwise a required one left out. */
  invalid: boolean;
}

/** What a caller's own actions get to submit the step with the form. */
export interface StepChecklistActions {
  /**
   * Saves the form's answers, and then, only if they were saved, runs
   * ``then``. An invalid or refused answer stops it and is shown on the form.
   */
  saveThen(then: () => Promise<unknown>): Promise<void>;
  /** Whether a save, or what follows it, is under way. */
  submitting: boolean;
  /**
   * The questions shown that stand in the way of submitting, in the form's
   * order: a required one left unanswered, or one whose answer is refused.
   */
  missing: MissingAnswer[];
  /** Whether the form holds answers not saved yet. */
  dirty: boolean;
  /** Whether a file answer is still uploading: nothing is saved until it is
   * in (see `uploadingFilesReason`). */
  uploading: boolean;
  /**
   * Whether the step has a form that could not be loaded: nothing can be
   * submitted with it, as its answers are unknown, and ``saveThen`` does
   * nothing. The form shows the error with a retry.
   */
  unavailable: boolean;
}

/** The workflow_states row for the step whose checklist is shown. */
export interface ChecklistStep {
  step: string;
  call_step_uuid?: string;
  checklist_status?: any;
  step_name?: string;
  kind?: string;
  completer?: string;
}

/** How far the form is answered, as the step's badge shows it. */
export interface ChecklistBadgeStatus {
  has_checklist: boolean;
  is_completed: boolean;
  completion_percentage: number;
}

export const stepChecklistKey = (
  proposalUuid: string,
  stepKey: string,
  contributionUuid?: string,
) =>
  ['ProposalStepChecklist', proposalUuid, stepKey, contributionUuid] as const;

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

/** The step's checklist as the form reads it; shared with the page rail. */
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
  staleTime: CHECKLIST_STALE_TIME,
});

/**
 * Whether the checklist is on the page: while it loads, and once it has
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

/**
 * Whether the form shows whoever fills it in an answer taken from an earlier
 * step that is not saved yet: completing the step without the form would
 * leave it out.
 */
export const hasUnsavedPrefill = (questions: any[] | undefined): boolean =>
  getVisibleQuestions(
    questions ?? [],
    complianceFieldName,
    withAutofillValues(
      questions ?? [],
      checklistInitialValues(questions ?? []),
    ),
  ).some((question) => question.prefill && !question.existing_answer);

export interface StepChecklistFormProps {
  proposalUuid: string;
  step: ChecklistStep;
  /** Whether the current user may answer (backend is the final authority). */
  canEdit: boolean;
  refetch?: () => void;
  /**
   * The contribution whose answers are shown and saved; the caller's own
   * contribution to the step when left out.
   */
  contributionUuid?: string;
  /** The form's own save button: "Save answers", "Save draft". */
  saveLabel: string;
  /** Whether that button is the form's primary one (it is, unless the
   * caller's actions are there). */
  savePrimary?: boolean;
  /** What the user is told once the answers are saved by that button. */
  savedMessage?: string;
  /** Close the dialog the form sits in once the answers are saved. */
  closeModal?: boolean;
  /**
   * Asked before the answers are saved, such as whether to answer for the
   * applicant: false stops the save.
   */
  confirmSave?(): Promise<boolean>;
  /** What is remarked about single questions, by question: what an approver
   * asked to change, say. */
  notes?: Record<string, string>;
  /** Shown while the form loads; a spinner by default. */
  loading?: ReactNode;
  /** Draws the frame around the form's questions and buttons. */
  renderFrame?(frame: {
    children: ReactNode;
    badgeStatus: ChecklistBadgeStatus | null;
  }): ReactNode;
  /**
   * The caller's actions next to the save button, such as submitting the
   * step: they save the form's answers first. Rendered even when there is no
   * form to save.
   */
  renderActions?(actions: StepChecklistActions): ReactNode;
  /** Rendered in the form while it can be edited: a guard against leaving
   * the page with answers not saved. */
  unsavedGuard?: ReactNode;
}

const NO_ANSWERS: MissingAnswer[] = [];

/**
 * A workflow step's form, its answers and its save. The responsible role
 * fills it while the step is active (canEdit); everyone else -- and everyone
 * after completion -- sees it read-only. The portal's proposal page and the
 * Expert workspace's report panel both draw it, each in their own frame.
 */
export const StepChecklistForm: FC<StepChecklistFormProps> = ({
  proposalUuid,
  step,
  canEdit,
  refetch,
  contributionUuid,
  saveLabel,
  savePrimary,
  savedMessage,
  closeModal = false,
  notes,
  confirmSave,
  loading,
  renderFrame,
  renderActions,
  unsavedGuard,
}) => {
  const { showSuccess } = useNotify();
  const queryClient = useQueryClient();
  const stepQuery = stepChecklistParams(step, contributionUuid);
  const checklistQuery = stepChecklistQuery(
    proposalUuid,
    step,
    contributionUuid,
  );
  const { queryKey } = checklistQuery;
  const {
    data: checklistData,
    isLoading,
    error,
    refetch: reload,
    isFetching,
  } = useQuery(checklistQuery);

  const questions = checklistData?.questions ?? [];

  // Badge reads live completion data from the fetched checklist (is_completed /
  // completion_percentage). The workflow_states `checklist_status` uses
  // different field names (checklist_completed / unanswered_required_count), so
  // feeding it straight to the badge left it stuck at "0% complete".
  const badgeStatus = useMemo<ChecklistBadgeStatus | null>(() => {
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

  // Every question hidden, by what earlier steps answered: no answer here
  // could show one, so there is nothing to fill in or save.
  const nothingAsked = !getVisibleQuestions(
    questions,
    complianceFieldName,
    formInitialValues,
  ).length;

  const answerFileUploader = useMemo(
    () =>
      toAnswerFileUploader((body) =>
        proposalProposalsUploadStepChecklistAnswerFile({
          path: { uuid: proposalUuid },
          query: stepChecklistParams(step, contributionUuid),
          body,
          ...formDataOptions,
        }).then((response) => {
          // The first file of a form with no contribution yet makes the
          // caller's slot, as the first save does.
          if (!contributionUuid) {
            void queryClient.invalidateQueries({
              queryKey: proposalContributionsKey(proposalUuid),
            });
          }
          return response;
        }),
      ),
    [proposalUuid, step, contributionUuid, queryClient],
  );
  // Saving waits for a file still uploading.
  const { upload: uploadFile, uploading } =
    usePendingUploads(answerFileUploader);

  // Runs as soon as a save went through, before the answers are read again.
  const onSaved = useRef<(() => void) | null>(null);
  const submitAnswers = useManagedMutation<
    any,
    any,
    ReturnType<typeof extractComplianceAnswers>
  >({
    mutationFn: (answers) =>
      proposalProposalsSubmitStepChecklistAnswers({
        path: { uuid: proposalUuid },
        query: stepQuery,
        body: answers,
      }).then((response) => {
        onSaved.current?.();
        return response;
      }),
    // A refused save is shown on the form, not in a toast.
    refetch,
    invalidateQueries: [
      { queryKey },
      { queryKey: proposalWorkflowStatesKey(proposalUuid) },
      { queryKey: proposalContributionsKey(proposalUuid) },
    ],
    closeModal,
  });

  // What runs once the answers are saved, when a caller's action rather
  // than the save button submitted the form. Read as the submit starts, so a
  // later save never runs it.
  const afterSave = useRef<(() => Promise<unknown>) | null>(null);
  const [following, setFollowing] = useState(false);
  const submit = async (
    values: Record<string, unknown>,
    form: FormApi<Record<string, unknown>>,
  ) => {
    const then = afterSave.current;
    afterSave.current = null;
    if (confirmSave && !(await confirmSave())) return;
    const shown = new Set(
      getVisibleQuestions(questions, complianceFieldName, values).map(
        complianceFieldName,
      ),
    );
    const answers = [
      ...withoutUnseenPrefills(
        extractComplianceAnswers(values, { questions }),
        questions,
        shown,
      ),
      ...clearedFillIns(questions, values),
    ];
    // What was sent is what the form starts from now, so that only what is
    // typed since counts as changed, and stays when the answers are read back.
    onSaved.current = () => form.initialize(values);
    try {
      await submitAnswers.mutateAsync(answers);
    } catch (saveError) {
      return answerSubmitErrors(saveError, answers, (field) =>
        shown.has(field),
      );
    }
    if (!then) {
      showSuccess(savedMessage ?? translate('Checklist answers saved.'));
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
    missing: NO_ANSWERS,
    dirty: false,
    uploading: false,
    unavailable: false,
  };

  const frame = (children: ReactNode) =>
    renderFrame
      ? renderFrame({
          children,
          badgeStatus: nothingAsked ? null : badgeStatus,
        })
      : children;

  if (isLoading) {
    return <>{loading ?? <LoadingSpinner />}</>;
  }
  // A step with a form whose form did not load: its answers are unknown, so
  // it is neither shown empty nor submitted without them. A refusal of a
  // step without a form, or of a reader the form is not for, still shows
  // nothing.
  if (
    error &&
    step.checklist_status?.has_checklist &&
    (renderActions || contributionUuid)
  ) {
    return (
      <>
        {frame(
          <>
            <AlertItem
              variant="error"
              type="floating"
              title={translate('Unable to load the form.')}
              actions={
                <BaseButton
                  label={translate('Try again')}
                  variant="tertiary"
                  size="sm"
                  pending={isFetching}
                  onClick={() => reload()}
                />
              }
            />
            {renderActions && (
              <div className="mt-3 flex flex-wrap justify-end gap-2.5">
                {renderActions({
                  ...withoutForm,
                  saveThen: () => Promise.resolve(),
                  unavailable: true,
                })}
              </div>
            )}
          </>,
        )}
      </>
    );
  }
  if (!showsStepChecklist({ data: checklistData, isLoading, error })) {
    return renderActions ? <>{renderActions(withoutForm)}</> : null;
  }

  return (
    <Form
      // Afresh for a reader: they see the answers stored, not what was typed.
      key={canEdit ? 'edit' : 'read'}
      onSubmit={submit}
      initialValues={formInitialValues}
      keepDirtyOnReinitialize
      mutators={{ ...arrayMutators }}
    >
      {({
        handleSubmit,
        values,
        form,
        submitting,
        submitError,
        errors,
        submitErrors,
        dirtyFieldsSinceLastSubmit,
        dirtySinceLastSubmit,
        dirty,
      }) => (
        // The answers are checked by the form, not the browser: a URL, email
        // or year input would otherwise cancel the submit on its own rules.
        <form onSubmit={handleSubmit} noValidate>
          {canEdit && unsavedGuard}
          {frame(
            <>
              {nothingAsked ? (
                <p className="text-sm text-tertiary">
                  {translate('No question of this form applies here.')}
                </p>
              ) : (
                <ChecklistQuestions
                  questions={questions}
                  values={values}
                  canEdit={canEdit}
                  uploadFile={uploadFile}
                  notes={notes}
                />
              )}
              {/* Until the answers are changed: then it may no longer hold. */}
              {submitError && !dirtySinceLastSubmit && (
                <AlertItem
                  variant="error"
                  type="floating"
                  className="mt-3"
                  title={submitError}
                />
              )}
              {(canEdit || renderActions) && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2.5">
                  {canEdit && !nothingAsked && (
                    <SubmitButton
                      submitting={submitAnswers.isPending && !following}
                      disabled={following || uploading}
                      disabledReason={
                        uploading
                          ? uploadingFilesReason()
                          : following
                            ? translate('The answers are being submitted.')
                            : undefined
                      }
                      variant={
                        (savePrimary ?? !renderActions) ? 'primary' : 'tertiary'
                      }
                      label={saveLabel}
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
                          missing: getMissingComplianceAnswers(
                            questions,
                            values,
                            answerErrors(
                              errors,
                              submitErrors,
                              dirtyFieldsSinceLastSubmit,
                            ),
                          ),
                          dirty,
                          uploading,
                          unavailable: false,
                        }
                      : withoutForm,
                  )}
                </div>
              )}
            </>,
          )}
        </form>
      )}
    </Form>
  );
};
