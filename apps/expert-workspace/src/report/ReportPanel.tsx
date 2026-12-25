import {
  ChatsCircleIcon,
  HourglassIcon,
  PaperPlaneTiltIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useFormState } from 'react-final-form';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  Proposal,
  proposalProposalsDeclineContribution,
  proposalProposalsSubmitContribution,
  ProposalRoleAssignment,
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';
import { SectionCard } from 'waldur-layout';
import { useNotify } from 'waldur-notifications';
import { uploadingFilesReason } from 'waldur-projects';
import {
  answeredQuestions,
  ApprovalStatusBadge,
  ApproveContributionActions,
  awaitsApproval,
  ContributionApprovals,
  EarlierReport,
  isContributionOpen,
  ownApproval,
  proposalContributionsKey,
  proposalWorkflowStatesKey,
  questionNotes,
  ReopenedNotice,
  StepAnswerList,
  StepChecklistActions,
  StepChecklistForm,
  stepChecklistQuery,
  StepInputsError,
  StepInputsList,
  SubmitContributionDialog,
  useContributionActions,
  useProposalContributions,
  useStepContributionAnswers,
  useStepInputs,
} from 'waldur-proposals';
import { useCurrentUser, useManagedMutation } from 'waldur-shell';
import {
  AlertItem,
  Badge,
  BaseButton,
  EmptyState,
  LoadingSpinner,
  TextLink,
  useModal,
} from 'waldur-ui';

import { portal, reportTaskUrl } from '../links';
import { useWorkflowStates } from '../proposal/queries';
import { EXPERT_WORKSPACE_QUERY_KEY } from '../queries';
import { block } from '../router';

import { clearReportDraft, ReportDraft, reportDraftKey } from './reportDraft';
import {
  entryKey,
  isOwn,
  myReportSteps,
  OPEN_CONTRIBUTION,
  reportCardId,
  ReportEntry,
  sameUuid,
} from './reportSteps';

/** What a report changes: the proposal's steps, its contributions and the
 * user's tasks. */
const reportQueries = (proposalUuid: string) => [
  { queryKey: proposalContributionsKey(proposalUuid) },
  { queryKey: proposalWorkflowStatesKey(proposalUuid) },
  { queryKey: [EXPERT_WORKSPACE_QUERY_KEY] },
];

/**
 * The proposal's contributions, as the panel reads them: a failed read is
 * an error, never an empty list, which would show the user's slots as blank
 * forms.
 */
const useReportContributions = (proposalUuid: string, enabled = true) =>
  useProposalContributions(proposalUuid, {
    enabled,
    surfaceErrors: true,
    // As the tasks are: a report handed on or taken back meanwhile shows
    // when the user comes back. A form with answers not saved holds its
    // card whatever the list says.
    refetchOnWindowFocus: 'always',
  });

/**
 * The reports the user writes on the proposal: the steps their
 * contributions are on, and those their roles will write once they start.
 * No blank report opens while the contributions are unknown, or their last
 * read failed.
 */
export const useMyReports = (
  proposalUuid: string,
  roles: ProposalRoleAssignment[],
  tasks: MyTask[],
  enabled: boolean,
) => {
  const userUuid = useCurrentUser()?.uuid;
  const states = useWorkflowStates(proposalUuid, enabled);
  const contributions = useReportContributions(proposalUuid, enabled);
  // Every slot the user has held on the page: one handed back since leaves
  // a stale task behind, which opens no blank report.
  const heldSlots = useRef(new Set<string>()).current;
  (contributions.data ?? []).forEach((contribution) => {
    if (userUuid && isOwn(contribution, userUuid)) {
      heldSlots.add(contribution.uuid);
    }
  });
  return {
    entries:
      userUuid && states.data && contributions.data
        ? myReportSteps({
            steps: states.data,
            contributions: contributions.data,
            roles,
            userUuid,
            tasks,
            allowOpen: contributions.status === 'success',
            heldSlots,
          })
        : [],
    isLoading: enabled && (states.isLoading || contributions.isLoading),
    isError: enabled && (states.isLoadingError || contributions.isLoadingError),
    refetch: () => Promise.all([states.refetch(), contributions.refetch()]),
  };
};

/** The key of the award response step (`AWARD_RESPONSE_KEY`). */
const AWARD_RESPONSE_KEY = 'award_response';

/**
 * Why the report cannot be changed now: the call is archived, which closes
 * its evaluation, as the portal says (`useArchivedCallReason`). Award-stage
 * work goes on.
 */
const archivedReason = (
  proposal: Proposal,
  step: ProposalWorkflowStepInstance,
) =>
  proposal.call_state === 'archived' &&
  step.phase !== 'extension' &&
  step.phase !== 'closing' &&
  step.step !== AWARD_RESPONSE_KEY
    ? translate(
        'The call is archived: its evaluation is closed until the call is activated again.',
      )
    : undefined;

/** Whether the user handed their own report on to someone else. */
const handedOnBy = (contribution: StepContribution, userUuid?: string) =>
  Boolean(contribution.delegate_uuid) &&
  sameUuid(contribution.contributor_uuid, userUuid) &&
  !sameUuid(contribution.delegate_uuid, userUuid);

/** Whether the user may still answer and submit the contribution. */
const isWritable = (
  step: ProposalWorkflowStepInstance,
  contribution: StepContribution,
) => contribution.can_fill && isContributionOpen(step, contribution);

/**
 * Whether the user may change the report: not on an archived call, whose
 * evaluation is closed; one with no contribution yet is theirs to start.
 */
const isWritableReport = (
  proposal: Proposal,
  step: ProposalWorkflowStepInstance,
  contribution: StepContribution | undefined,
) =>
  !archivedReason(proposal, step) &&
  (contribution ? isWritable(step, contribution) : step.status === 'active');

/** The report's state, beside its title. */
const ReportBadge = ({
  entry,
  withdrawn,
}: {
  entry: ReportEntry;
  withdrawn?: boolean;
}) => {
  const userUuid = useCurrentUser()?.uuid;
  if (withdrawn) {
    return (
      <Badge variant="neutral" shape="pill">
        {translate('Withdrawn')}
      </Badge>
    );
  }
  if (entry.kind === 'approval') {
    return entry.contribution.can_approve ? (
      <Badge variant="warning" shape="pill">
        {translate('Your approval is needed')}
      </Badge>
    ) : (
      <ApprovalStatusBadge
        status={ownApproval(entry.contribution)?.status ?? 'pending'}
      />
    );
  }
  if (entry.kind !== 'contribution') {
    return (
      <Badge variant="neutral" shape="pill">
        {translate('Not started')}
      </Badge>
    );
  }
  const { contribution } = entry;
  if (contribution.can_accept) {
    return (
      <Badge variant="warning" shape="pill">
        {translate('Handed to you')}
      </Badge>
    );
  }
  if (awaitsApproval(contribution, entry.step)) {
    return (
      <Badge variant="warning" shape="pill">
        {translate('Awaiting approval')}
      </Badge>
    );
  }
  if (contribution.status === 'submitted') {
    return (
      <Badge variant="success" shape="pill">
        {translate('Submitted')}
      </Badge>
    );
  }
  if (contribution.status === 'declined') {
    return (
      <Badge variant="neutral" shape="pill">
        {translate('Declined')}
      </Badge>
    );
  }
  if (handedOnBy(contribution, userUuid)) {
    return (
      <Badge variant="neutral" shape="pill">
        {contribution.delegate_full_name
          ? translate('Handed to {name}', {
              name: contribution.delegate_full_name,
            })
          : translate('Handed on')}
      </Badge>
    );
  }
  return (
    <Badge variant="info" shape="pill">
      {translate('Draft')}
    </Badge>
  );
};

/**
 * What the report reads besides the proposal: the earlier expert reports,
 * such as both individual reports above the consolidated one. The technical
 * assessment, which every report reads, has its own tab.
 */
const EarlierReports = ({
  proposalUuid,
  step,
}: {
  proposalUuid: string;
  step: ProposalWorkflowStepInstance;
}) => {
  const { data, isLoading, isError } = useStepInputs(
    proposalUuid,
    step.call_step_uuid,
  );
  if (isLoading) return <LoadingSpinner />;
  if (isError) return <StepInputsError />;
  const reports = (data ?? []).filter(
    (output) => !output.step.per_requested_offering,
  );
  if (!reports.length) return null;
  return (
    <section
      aria-label={translate('Reports this one is based on')}
      className="flex flex-col gap-3 border-b border-divider pb-4"
      data-testid="earlier-reports"
    >
      <StepInputsList outputs={reports} />
    </section>
  );
};

/** The names of questions, for the user. */
const describeQuestions = (questions: StepChecklistActions['missing']) =>
  questions.map((question) => question.description).join('; ');

/** What stands in the way of submitting, in the form's words. */
const describeBlockers = (missing: StepChecklistActions['missing']) => {
  const unanswered = missing.filter((question) => !question.invalid);
  const invalid = missing.filter((question) => question.invalid);
  return [
    unanswered.length
      ? translate('Still to answer: {questions}', {
          questions: describeQuestions(unanswered),
        })
      : null,
    invalid.length
      ? translate('To correct: {questions}', {
          questions: describeQuestions(invalid),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
};

/** What the report changes besides the proposal's own queries. */
const useInvalidateTasks = () => {
  const queryClient = useQueryClient();
  return () =>
    void queryClient.invalidateQueries({
      queryKey: [EXPERT_WORKSPACE_QUERY_KEY],
    });
};

/**
 * Declining the report, worded by what the backend does with it: the
 * person it was handed to hands it back to its holder, who is told, and
 * their reason is not kept; anyone else takes it out of the step's work
 * with a reason (a contributor declines it, a call manager withdraws it).
 */
const useDecline = (
  proposal: Proposal,
  contribution: StepContribution | undefined,
  dirty: boolean,
) => {
  const userUuid = useCurrentUser()?.uuid;
  const { showSuccess } = useNotify();
  const card = useContext(ReportCardContext);
  const handedToMe =
    Boolean(contribution) &&
    sameUuid(contribution.delegate_uuid, userUuid) &&
    !sameUuid(contribution.contributor_uuid, userUuid);
  // Answers typed and not saved yet go with the form.
  const withUnsaved = (text: string) =>
    dirty ? (
      <>
        <p>{text}</p>
        <p className="mb-0">
          {translate('The answers not saved yet are lost.')}
        </p>
      </>
    ) : (
      text
    );
  const mutation = useManagedMutation<
    Awaited<ReturnType<typeof proposalProposalsDeclineContribution>>,
    unknown,
    { input?: string }
  >({
    mutationFn: async (result) => {
      const response = await proposalProposalsDeclineContribution({
        path: { uuid: proposal.uuid },
        body: {
          contribution_uuid: contribution.uuid,
          comment: handedToMe ? '' : (result?.input?.trim() ?? ''),
        },
      });
      // Its card stays, saying so, before the contributions read again
      // leave it out; one handed back goes, answers not saved and all.
      clearReportDraft(
        reportDraftKey(
          userUuid,
          proposal.uuid,
          contribution.call_step_uuid,
          contribution.uuid,
        ),
      );
      if (handedToMe) {
        card?.released();
      } else if (response?.data?.status === 'withdrawn') {
        card?.withdrawn();
      }
      return response;
    },
    confirmation: handedToMe
      ? {
          title: translate('Hand the report back'),
          body: withUnsaved(
            translate(
              'The report goes back to whoever handed it to you, who is told.',
            ),
          ),
          options: {
            positiveButton: translate('Hand back'),
            positiveButtonVariant: 'danger',
          },
        }
      : {
          title: translate('Decline the report'),
          body: withUnsaved(
            translate(
              "You will not write this report: it is taken out of the step's work, with your reason.",
            ),
          ),
          options: {
            positiveButton: translate('Decline'),
            positiveButtonVariant: 'danger',
            showInput: true,
            inputLabel: translate('Reason'),
            inputPlaceholder: translate('Why you cannot write it'),
            inputRequired: true,
          },
        },
    // What the backend made of it: a call manager's report is withdrawn.
    onSuccess: (response) => {
      if (handedToMe) {
        showSuccess(translate('The report is handed back.'));
      } else if (response?.data?.status === 'withdrawn') {
        showSuccess(
          translate(
            "The report is withdrawn: it is no longer part of the step's work.",
          ),
        );
      } else {
        showSuccess(translate('You declined the report.'));
      }
    },
    errorMessage: translate('Unable to decline the report.'),
    invalidateQueries: reportQueries(proposal.uuid),
    closeModal: false,
  });
  return {
    decline: mutation,
    label: handedToMe ? translate('Hand back') : translate('Decline'),
  };
};

/**
 * Save draft's companions: where the form stands, Decline, and Submit,
 * which saves first and is disabled, naming them, while a required answer
 * is missing, an answer is refused or a file is still uploading. A form
 * that did not load offers no Submit. A report with no contribution yet
 * (kind `open`) is submitted by its step: the backend makes the slot, as
 * the first save does.
 */
const ReportActions = ({
  proposal,
  step,
  contribution,
  actions,
  onSubmitting,
}: {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contribution?: StepContribution;
  actions: StepChecklistActions;
  /** Told when a submission starts and once it has settled. */
  onSubmitting?(submitting: boolean): void;
}) => {
  const { openDialog } = useModal();
  const { showError } = useNotify();
  const userUuid = useCurrentUser()?.uuid;
  const invalidateTasks = useInvalidateTasks();
  const contributions = useReportContributions(proposal.uuid);
  const submit = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      proposalProposalsSubmitContribution({
        path: { uuid: proposal.uuid },
        body: contribution
          ? { contribution_uuid: contribution.uuid }
          : { step_uuid: step.call_step_uuid },
      }),
    successMessage: translate('Your report is submitted.'),
    errorMessage: translate('Unable to submit the report.'),
    invalidateQueries: reportQueries(proposal.uuid),
    closeModal: false,
  });
  const { decline, label: declineLabel } = useDecline(
    proposal,
    contribution,
    actions.dirty,
  );
  const submitting = actions.submitting || submit.isPending;
  const missing = actions.missing;
  const status = missing.length
    ? describeBlockers(missing)
    : actions.dirty
      ? translate('Changes not saved yet')
      : null;
  const submitBlocked = missing.length > 0 || actions.uploading;

  /** The outcome dialog, for the contribution the save made if need be. */
  const openOutcomeDialog = async () => {
    const own =
      contribution ??
      (await contributions.refetch()).data?.find(
        (item) =>
          sameUuid(item.proposal_step_uuid, step.uuid) &&
          isOwn(item, userUuid) &&
          !item.review_uuid &&
          OPEN_CONTRIBUTION.includes(item.status),
      );
    if (!own) {
      showError(
        translate(
          'Your answers are saved, but the report to submit was not found. Reload the page and submit it again.',
        ),
      );
      return;
    }
    openDialog(SubmitContributionDialog, {
      resolve: {
        proposal,
        step,
        contribution: own,
        title: step.step_name,
        // Its own invalidations leave out the user's tasks.
        refetch: invalidateTasks,
      },
    });
  };

  return (
    <>
      {status ? (
        // A row of its own above the buttons.
        <span
          className="order-first basis-full text-end text-sm text-tertiary"
          data-testid="report-progress"
        >
          {status}
        </span>
      ) : null}
      {contribution ? (
        <BaseButton
          label={declineLabel}
          iconNode={<XIcon weight="bold" />}
          variant="tertiary"
          size="lg"
          pending={decline.isPending}
          disabled={submitting}
          disabledReason={
            submitting ? translate('The report is being submitted.') : undefined
          }
          onClick={() => decline.mutate(undefined)}
        />
      ) : null}
      {actions.unavailable ? null : (
        <BaseButton
          label={translate('Submit report')}
          iconNode={<PaperPlaneTiltIcon weight="bold" />}
          variant="primary"
          size="lg"
          disabled={submitBlocked || decline.isPending}
          disabledReason={
            actions.uploading
              ? uploadingFilesReason()
              : missing.length
                ? describeBlockers(missing)
                : decline.isPending
                  ? translate('The report is being declined.')
                  : undefined
          }
          pending={submitting}
          onClick={async () => {
            onSubmitting?.(true);
            try {
              await actions.saveThen(async () => {
                // A step whose contributions conclude something asks for
                // it in the dialog; a report is otherwise only handed in.
                if (step.contribution_outcomes?.length) {
                  await openOutcomeDialog();
                  return;
                }
                await submit.mutateAsync(undefined);
              });
            } finally {
              onSubmitting?.(false);
            }
          }}
        />
      )}
    </>
  );
};

/**
 * A report handed to the user, waiting for them to take it over: accepting
 * opens its form; declining hands it back.
 */
const HandedToYou = ({
  proposal,
  step,
  contribution,
}: {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
}) => {
  const invalidateTasks = useInvalidateTasks();
  const { accept } = useContributionActions(
    proposal,
    contribution,
    invalidateTasks,
  );
  const { decline } = useDecline(proposal, contribution, false);
  const archived = archivedReason(proposal, step);
  return (
    <div className="flex flex-col gap-3" data-testid="handed-to-you">
      <p className="mb-0 text-secondary">
        {translate(
          'This report is handed to you. Accept it to write it, or hand it back.',
        )}
      </p>
      <div className="flex flex-wrap justify-end gap-2.5">
        <BaseButton
          label={translate('Hand back')}
          variant="tertiary"
          size="lg"
          pending={decline.isPending}
          disabled={accept.isPending || Boolean(archived)}
          disabledReason={
            archived ??
            (accept.isPending
              ? translate('The report is being accepted.')
              : undefined)
          }
          onClick={() => decline.mutate(undefined)}
        />
        <BaseButton
          label={translate('Accept')}
          variant="primary"
          size="lg"
          pending={accept.isPending}
          disabled={decline.isPending || Boolean(archived)}
          disabledReason={
            archived ??
            (decline.isPending
              ? translate('The report is being handed back.')
              : undefined)
          }
          onClick={() => accept.mutate(undefined)}
        />
      </div>
    </div>
  );
};

/**
 * What a report's card tells the panel: whether its form holds answers not
 * saved yet, that its report was withdrawn, and that it is no longer the
 * user's (handed back), whatever its form holds.
 */
interface ReportCard {
  dirty(dirty: boolean): void;
  withdrawn(): void;
  released(): void;
}

const ReportCardContext = createContext<ReportCard | null>(null);

/** Tells the panel whether the form holds answers not saved yet. */
const UnsavedAnswersGuard = () => {
  const { dirty } = useFormState({ subscription: { dirty: true } });
  const card = useContext(ReportCardContext);
  useEffect(() => {
    card?.dirty(dirty);
  }, [card, dirty]);
  useEffect(() => () => card?.dirty(false), [card]);
  return null;
};

/**
 * While a form holds answers not saved yet, leaving the page asks first,
 * once whichever forms do: the browser's own prompt on closing or reloading
 * the tab and on a portal link, the app's on one of its own links. Back and
 * forward are not asked about: the form's draft (ReportDraft) keeps the
 * answers for when the user comes back.
 */
const useLeaveGuard = (dirty: boolean) => {
  const { confirm, closeDialog } = useModal();
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older Safari asks only when this is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    const release = block(() => {
      // Back or forward while the user is asked moves the page on its own:
      // the question is moot, and goes, answered as staying (the router
      // drops the move asked about).
      let stay = () => undefined as void;
      const moot = new Promise<boolean>((resolve) => {
        stay = () => resolve(false);
      });
      const onMove = () => {
        closeDialog('HIDE_CONFIRM');
        stay();
      };
      window.addEventListener('popstate', onMove);
      return Promise.race([
        confirm(
          translate('Unsaved changes'),
          translate(
            'Your answers not saved yet are kept in this tab and come back when you return to the report, but they are not saved.',
          ),
          {
            positiveButton: translate('Leave page'),
            negativeButton: translate('Stay'),
          },
        ).then(
          () => true,
          () => false,
        ),
        moot,
      ]).finally(() => window.removeEventListener('popstate', onMove));
    });
    return () => {
      window.removeEventListener('beforeunload', warn);
      release();
    };
  }, [dirty, confirm, closeDialog]);
};

/** When the saved draft was last changed, beside the form. */
const DraftSaved = ({
  proposalUuid,
  step,
  contribution,
}: {
  proposalUuid: string;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
}) => {
  // The form's own query, read from the cache.
  const { data } = useQuery(
    stepChecklistQuery(proposalUuid, step, contribution.uuid),
  );
  const modified = data?.completion?.modified;
  return modified ? (
    <span className="text-sm text-tertiary" data-testid="draft-saved">
      {translate('Draft saved {date}', { date: formatDateTime(modified) })}
    </span>
  ) : null;
};

/**
 * What a report not open yet waits for, step by step of those it reads: the
 * reports of a step still being written, or a step whose reports are all in
 * and that waits for whoever completes it. That is done in the portal: a
 * user who completes it gets a link there.
 */
const WaitingFor = ({
  step,
  steps,
  tasks,
}: {
  step: ProposalWorkflowStepInstance;
  steps: ProposalWorkflowStepInstance[];
  tasks: MyTask[];
}) => {
  const inputs = steps.filter(
    (other) =>
      step.input_step_uuids?.includes(other.call_step_uuid) &&
      other.status !== 'completed',
  );
  // Every report in: only the backend knows, and says so to whoever
  // completes the step. Anyone else may read only their own report of it
  // (a blind step), so it waits for the reports.
  const allIn = (input: ProposalWorkflowStepInstance) =>
    Boolean(input.ready_to_complete);
  const writing = inputs.filter((input) => !allIn(input));
  const completing = inputs.filter(allIn);
  const names = (list: ProposalWorkflowStepInstance[]) =>
    list.map((input) => input.step_name).join(', ');
  const completeTasks = completing.flatMap((input) =>
    tasks.filter(
      (task) =>
        task.needed === 'complete' &&
        sameUuid(task.call_step_uuid, input.call_step_uuid),
    ),
  );
  const message = writing.length
    ? translate(
        'The form opens once the reports are submitted. Waiting for: {steps}.',
        { steps: names(writing) },
      )
    : completing.length
      ? translate(
          'Every report of {steps} is in. The form opens once the step is completed.',
          { steps: names(completing) },
        )
      : translate('The form opens once the earlier steps are complete.');
  return (
    <EmptyState
      size="sm"
      title={
        <span className="inline-flex items-center gap-1.5">
          <HourglassIcon weight="bold" aria-hidden />
          {translate('Not open yet')}
        </span>
      }
      message={
        <>
          {message}
          {!writing.length &&
            completeTasks.map((task) => {
              const href = reportTaskUrl(task);
              return href ? (
                <span key={task.key}>
                  {' '}
                  <TextLink to={href}>
                    {translate('Complete it in the portal')}
                  </TextLink>
                </span>
              ) : null;
            })}
        </>
      }
    />
  );
};

/**
 * The step's discussion, where the call holds one for the people working
 * on it: its room is in the portal's team chat.
 */
const StepDiscussion = ({
  proposalUuid,
  step,
}: {
  proposalUuid: string;
  step: ProposalWorkflowStepInstance;
}) => {
  const discussion = step.discussion;
  if (!discussion || (!discussion.uuid && !discussion.can_open)) return null;
  return (
    <p
      className="mb-0 flex items-center gap-2 text-sm text-tertiary"
      data-testid="step-discussion"
    >
      <ChatsCircleIcon weight="bold" aria-hidden />
      <span>
        {discussion.state === 'closed'
          ? translate("The step's discussion is closed.")
          : translate(
              'The people writing this step discuss it in a room of their own.',
            )}{' '}
        <TextLink
          to={portal.page(
            `/proposals/${encodeURIComponent(proposalUuid)}/#step-discussions`,
          )}
        >
          {translate('Open the discussion in the portal')}
        </TextLink>
      </span>
    </p>
  );
};

/**
 * Another expert's report the user is asked to approve: its answers, and
 * the two ways to answer. Its author is not named
 * where the experts do not know one another.
 */
const ReportToApprove = ({
  proposal,
  step,
  contribution,
}: {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
}) => {
  const invalidateTasks = useInvalidateTasks();
  // A step without a form has a comment to read, and no answers to ask for.
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  const { data, isLoading, isFetching, refetch } = useStepContributionAnswers(
    proposal.uuid,
    step.call_step_uuid,
    hasForm,
  );
  if (isLoading) return <LoadingSpinner />;
  const failed = hasForm && !data;
  const answers = data?.[contribution.uuid]?.answers;
  return (
    <div className="flex flex-col gap-4" data-testid="report-to-approve">
      <ReopenedNotice reopening={contribution.reopening} />
      {failed ? (
        <AlertItem
          variant="error"
          type="floating"
          title={translate('Unable to load the report.')}
          actions={
            <BaseButton
              label={translate('Try again')}
              variant="tertiary"
              size="sm"
              pending={isFetching}
              onClick={() => refetch()}
            />
          }
        />
      ) : (
        <StepAnswerList answers={answers} />
      )}
      {contribution.comment ? (
        <p className="mb-0 whitespace-pre-line">{contribution.comment}</p>
      ) : null}
      <ContributionApprovals
        contribution={contribution}
        questions={answeredQuestions(answers)}
      />
      <ApproveContributionActions
        proposal={proposal}
        contribution={contribution}
        title={step.step_name}
        questions={answeredQuestions(answers)}
        disabledReason={
          archivedReason(proposal, step) ??
          (failed ? translate('The report did not load.') : undefined)
        }
        refetch={invalidateTasks}
      />
      <StepDiscussion proposalUuid={proposal.uuid} step={step} />
    </div>
  );
};

/** The approvals of the user's own report, naming the questions the
 * approvers commented on. */
const OwnReportApprovals = ({
  proposalUuid,
  step,
  contribution,
}: {
  proposalUuid: string;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
}) => {
  const { data } = useStepContributionAnswers(
    proposalUuid,
    step.call_step_uuid,
    Boolean(contribution.approvals?.length) &&
      Boolean(step.checklist_status?.has_checklist),
  );
  return (
    <ContributionApprovals
      contribution={contribution}
      questions={answeredQuestions(data?.[contribution.uuid]?.answers)}
    />
  );
};

const ReportBody = ({
  proposal,
  entry,
  steps,
  tasks,
  withdrawn,
  released,
  onSubmitting,
}: {
  proposal: Proposal;
  entry: ReportEntry;
  steps: ProposalWorkflowStepInstance[];
  tasks: MyTask[];
  /** Whether the user has just withdrawn the report. */
  withdrawn?: boolean;
  /** Whether the user has just handed it back: it keeps no draft. */
  released?: boolean;
  /** For a report with no slot yet: told while it is being submitted. */
  onSubmitting?(submitting: boolean): void;
}) => {
  const userUuid = useCurrentUser()?.uuid;
  const queryClient = useQueryClient();
  const { step } = entry;
  const contribution =
    entry.kind === 'contribution' ? entry.contribution : undefined;
  const draftKey = reportDraftKey(
    userUuid,
    proposal.uuid,
    step.call_step_uuid,
    contribution?.uuid,
  );
  const editable =
    !withdrawn &&
    !released &&
    entry.kind !== 'waiting' &&
    entry.kind !== 'approval' &&
    !contribution?.can_accept &&
    isWritableReport(proposal, step, contribution);
  // A report no longer the user's to change keeps no draft of it.
  useEffect(() => {
    if (!editable) clearReportDraft(draftKey);
  }, [editable, draftKey]);
  // Coming back to the page, the form's answers are read afresh rather
  // than taken from before: they may have been saved elsewhere since, and
  // a draft is brought back over the saved answers only.
  // Only where the form shows: a report handed to the user and not taken
  // over yet is not theirs to read.
  const showsForm =
    !withdrawn &&
    entry.kind !== 'waiting' &&
    entry.kind !== 'approval' &&
    contribution?.status !== 'declined' &&
    !contribution?.can_accept;
  useEffect(() => {
    const { queryKey } = stepChecklistQuery(
      proposal.uuid,
      step,
      contribution?.uuid,
    );
    if (showsForm && queryClient.getQueryState(queryKey)?.dataUpdatedAt) {
      void queryClient.refetchQueries(
        { queryKey, exact: true },
        { cancelRefetch: false },
      );
    }
    // On mount only: the form reads its own answers after that.
  }, []);
  if (withdrawn) {
    return (
      <p className="mb-0 text-secondary">
        {translate(
          "You withdrew this report: it is no longer part of the step's work.",
        )}
      </p>
    );
  }
  if (entry.kind === 'waiting') {
    return <WaitingFor step={step} steps={steps} tasks={tasks} />;
  }
  if (entry.kind === 'approval') {
    return (
      <ReportToApprove
        proposal={proposal}
        step={step}
        contribution={entry.contribution}
      />
    );
  }
  if (contribution?.status === 'declined') {
    return (
      <p className="mb-0 whitespace-pre-line text-secondary">
        {contribution.comment
          ? translate('You declined this report: {reason}', {
              reason: contribution.comment,
            })
          : translate('You declined this report.')}
      </p>
    );
  }
  if (contribution?.can_accept) {
    return (
      <HandedToYou
        proposal={proposal}
        step={step}
        contribution={contribution}
      />
    );
  }
  const archived = archivedReason(proposal, step);
  const writable = isWritableReport(proposal, step, contribution);
  const handedOn = contribution && handedOnBy(contribution, userUuid);
  return (
    <div className="flex flex-col gap-4">
      <ReopenedNotice own reopening={contribution?.reopening} />
      {contribution ? (
        <OwnReportApprovals
          proposalUuid={proposal.uuid}
          step={step}
          contribution={contribution}
        />
      ) : null}
      <EarlierReport proposalUuid={proposal.uuid} step={step} />
      <EarlierReports proposalUuid={proposal.uuid} step={step} />
      {archived ? (
        <p className="mb-0 text-sm text-tertiary" data-testid="report-archived">
          {archived}
        </p>
      ) : null}
      {handedOn ? (
        <p className="mb-0 text-sm text-tertiary" data-testid="handed-on">
          {contribution.delegate_full_name
            ? translate(
                'You handed this report to {name}: it is theirs to write until they hand it back.',
                { name: contribution.delegate_full_name },
              )
            : translate(
                'You handed this report on: it is not yours to write until it is handed back.',
              )}
        </p>
      ) : null}
      {contribution?.status === 'submitted' && contribution.submitted_at ? (
        <p className="mb-0 text-sm text-tertiary">
          {translate('Submitted {date}', {
            date: formatDateTime(contribution.submitted_at),
          })}
        </p>
      ) : writable && contribution ? (
        <DraftSaved
          proposalUuid={proposal.uuid}
          step={step}
          contribution={contribution}
        />
      ) : null}
      <StepChecklistForm
        proposalUuid={proposal.uuid}
        step={step}
        canEdit={writable}
        contributionUuid={contribution?.uuid}
        notes={questionNotes(contribution)}
        saveLabel={translate('Save draft')}
        savePrimary={false}
        savedMessage={translate('Draft saved.')}
        unsavedGuard={
          <>
            <UnsavedAnswersGuard />
            {draftKey && !released ? (
              <ReportDraft
                draftKey={draftKey}
                blankKey={
                  // The user's own slot, which a blank report of theirs
                  // may have turned into; never one handed to them.
                  contribution &&
                  sameUuid(contribution.contributor_uuid, userUuid) &&
                  !contribution.delegate_uuid
                    ? reportDraftKey(
                        userUuid,
                        proposal.uuid,
                        step.call_step_uuid,
                      )
                    : undefined
                }
                proposalUuid={proposal.uuid}
                step={step}
                contributionUuid={contribution?.uuid}
              />
            ) : null}
          </>
        }
        renderActions={
          writable
            ? (actions) => (
                <ReportActions
                  proposal={proposal}
                  step={step}
                  contribution={contribution}
                  actions={actions}
                  onSubmitting={contribution ? undefined : onSubmitting}
                />
              )
            : undefined
        }
      />
      <StepDiscussion proposalUuid={proposal.uuid} step={step} />
    </div>
  );
};

/** The report a URL's hash names (reportHref), or none. */
const reportInHash = () => {
  try {
    const id = decodeURIComponent(window.location.hash.slice(1));
    return id.startsWith('report-') ? id : null;
  } catch {
    // A malformed hash names nothing.
    return null;
  }
};

/** What the user does that ends keeping the report in view. */
const USER_SCROLLS = ['wheel', 'touchstart', 'keydown', 'pointerdown'];

/**
 * The card a report's id names: the contribution's own, or, for a step's
 * (or a contribution no longer there), the step's first card.
 */
const findReportCard = (container: HTMLElement | null, id: string) => {
  const exact = document.getElementById(id);
  if (exact) return exact;
  const cards = Array.from(
    container?.querySelectorAll<HTMLElement>('[data-report-step]') ?? [],
  );
  return (
    cards.find((card) => {
      const step = reportCardId(card.dataset.reportStep ?? '');
      return id === step || id.startsWith(`${step}-`);
    }) ?? null
  );
};

/**
 * A task opens the page at its report (reportHref). The forms around it
 * load after it is drawn and move it, so it is kept in view as the page
 * settles, until the user scrolls or acts, or a while has passed.
 */
const useScrollToReport = (container: RefObject<HTMLElement>) => {
  useEffect(() => {
    const id = reportInHash();
    if (!id) return;
    const scroll = () =>
      findReportCard(container.current, id)?.scrollIntoView?.({
        block: 'start',
      });
    scroll();
    const target = container.current?.parentElement ?? container.current;
    if (!target || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(scroll);
    observer.observe(target);
    if (container.current && container.current !== target) {
      observer.observe(container.current);
    }
    const stop = () => {
      observer.disconnect();
      USER_SCROLLS.forEach((name) => window.removeEventListener(name, stop));
      window.clearTimeout(timer);
    };
    USER_SCROLLS.forEach((name) =>
      window.addEventListener(name, stop, { passive: true }),
    );
    const timer = window.setTimeout(stop, 10_000);
    return stop;
  }, [container]);
};

/** A report on the panel: its card's key, and what the card shows. */
interface ShownReport {
  key: string;
  entry: ReportEntry;
  withdrawn?: boolean;
}

/**
 * What the panel shows of the reports: ``entries``, the reports as last
 * read, kept steady where they change under a form in use.
 *
 * - A slot made for a report with no slot yet (by its first save, file or
 *   submission) takes over that report's card, so the form stays where it
 *   is (``inherited``, slot key to card key).
 * - While a card's form holds answers not saved yet, or is being
 *   submitted (``held``), a report with no slot yet stays one, and a
 *   report gone from the list stays in its place: a form in use never
 *   vanishes under the user.
 * - A report the user withdrew stays, saying so.
 */
const showReports = (
  entries: ReportEntry[],
  previous: ShownReport[],
  inherited: Map<string, string>,
  held: (key: string) => boolean,
  withdrawn: Record<string, boolean>,
): ShownReport[] => {
  const before = new Map(previous.map((report) => [report.key, report]));
  const taken = new Set(inherited.values());
  const next = entries.map((entry): ShownReport => {
    const own = entryKey(entry);
    let key = inherited.get(own) ?? own;
    if (entry.kind === 'contribution' && key === own && !before.has(own)) {
      const blank = entryKey({ kind: 'open', step: entry.step });
      const stillBlank = entries.some(
        (other) => other.kind === 'open' && other.step.uuid === entry.step.uuid,
      );
      if (before.has(blank) && !stillBlank && !taken.has(blank)) {
        inherited.set(own, blank);
        taken.add(blank);
        key = blank;
      }
    }
    const shown = before.get(key);
    if (
      held(key) &&
      shown?.entry.kind === 'open' &&
      entry.kind === 'contribution'
    ) {
      return shown;
    }
    return { key, entry };
  });
  const keys = new Set(next.map((report) => report.key));
  previous.forEach((report, index) => {
    if (keys.has(report.key)) return;
    if (withdrawn[report.key]) {
      next.splice(Math.min(index, next.length), 0, {
        ...report,
        withdrawn: true,
      });
    } else if (held(report.key)) {
      next.splice(Math.min(index, next.length), 0, report);
    }
  });
  return next;
};

/**
 * The reports the user writes on the proposal, beside it: each step's form
 * as the call configures it, a draft saved and come back to, submitted once
 * every required answer is given, one card per report (a report handed to
 * the user is one more on its step). A report based on earlier ones (the
 * lead rapporteur's consolidated report) shows them read-only above its
 * form, and opens only once they are submitted. The forms never show who
 * answered: an answer's author is not drawn.
 */
export const ReportPanel = ({
  proposal,
  entries,
  tasks,
}: {
  proposal: Proposal;
  entries: ReportEntry[];
  /** The user's tasks on the proposal. */
  tasks: MyTask[];
}) => {
  const queryClient = useQueryClient();
  const states = useWorkflowStates(proposal.uuid, true);
  const contributionsQuery = useReportContributions(proposal.uuid);
  const steps = states.data ?? [];
  const container = useRef<HTMLDivElement>(null);
  useScrollToReport(container);

  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState<Record<string, boolean>>({});
  const [withdrawn, setWithdrawn] = useState<Record<string, boolean>>({});
  const [released, setReleased] = useState<Record<string, boolean>>({});
  const previous = useRef<ShownReport[]>([]);
  const inherited = useRef(new Map<string, string>());
  const held = (key: string) =>
    Boolean((dirty[key] || submitting[key]) && !released[key]);
  const shown = showReports(
    entries,
    previous.current,
    inherited.current,
    held,
    withdrawn,
  );
  useEffect(() => {
    previous.current = shown;
  });
  // The reports as last read, by card: what a card turns into once let go.
  const latest = useRef(new Map<string, ReportEntry>());
  latest.current = new Map(
    entries.map((entry) => [
      inherited.current.get(entryKey(entry)) ?? entryKey(entry),
      entry,
    ]),
  );

  /**
   * A card let go of turns from a report with no slot yet into its slot's:
   * the slot's form starts from the answers the blank one holds, read
   * again at once, rather than from nothing while it loads.
   */
  const letGo = (key: string) => {
    const entry = latest.current.get(key);
    // Only the slot that took over a blank report's card.
    if (entry?.kind !== 'contribution' || key === entryKey(entry)) return;
    const blank = stepChecklistQuery(proposal.uuid, entry.step).queryKey;
    const slot = stepChecklistQuery(
      proposal.uuid,
      entry.step,
      entry.contribution.uuid,
    ).queryKey;
    const answers = queryClient.getQueryData(blank);
    if (answers && !queryClient.getQueryData(slot)) {
      // Stale at once, so the slot's own answers are read on top.
      queryClient.setQueryData(slot, answers, { updatedAt: 0 });
    }
  };
  const update =
    (setter: typeof setDirty, other: Record<string, boolean>, key: string) =>
    (on: boolean) => {
      if (!on && !other[key]) letGo(key);
      setter((current) =>
        Boolean(current[key]) === on ? current : { ...current, [key]: on },
      );
    };
  // One card's line to the panel, the same object for as long as the card
  // stays, so that its form's effects run only when what they say changes.
  const cards = useRef(new Map<string, ReportCard>());
  const latestUpdate = useRef({ dirty, submitting });
  latestUpdate.current = { dirty, submitting };
  const cardFor = useCallback((key: string) => {
    let card = cards.current.get(key);
    if (!card) {
      card = {
        dirty: (on) =>
          update(setDirty, latestUpdate.current.submitting, key)(on),
        withdrawn: () =>
          setWithdrawn((current) => ({ ...current, [key]: true })),
        released: () => setReleased((current) => ({ ...current, [key]: true })),
      };
      cards.current.set(key, card);
    }
    return card;
    // The card reads the panel's latest state through refs.
  }, []);
  // A report handed back is let go only until it is gone from the list: if
  // it is handed to the user again, its card holds and guards as any other.
  const listed = [...latest.current.keys()].join(' ');
  useEffect(() => {
    const keys = new Set(listed.split(' '));
    setReleased((current) => {
      const gone = Object.keys(current).filter((key) => !keys.has(key));
      if (!gone.length) return current;
      const next = { ...current };
      gone.forEach((key) => delete next[key]);
      return next;
    });
  }, [listed]);
  const holdWhileSubmitting = (key: string) => (on: boolean) =>
    update(setSubmitting, latestUpdate.current.dirty, key)(on);

  useLeaveGuard(Object.keys(dirty).some((key) => held(key) && dirty[key]));

  return (
    <div
      ref={container}
      className="flex flex-col gap-5"
      data-testid="report-panel"
    >
      {states.isError || contributionsQuery.isError ? (
        <AlertItem
          variant="error"
          type="floating"
          title={translate('Unable to load your reports.')}
          actions={
            <BaseButton
              label={translate('Try again')}
              variant="tertiary"
              size="sm"
              pending={states.isFetching || contributionsQuery.isFetching}
              onClick={() =>
                void Promise.all([
                  states.refetch(),
                  contributionsQuery.refetch(),
                ])
              }
            />
          }
        />
      ) : null}
      {shown.length ? (
        shown.map(({ key, entry, withdrawn: gone }) => (
          <ReportCardContext.Provider key={key} value={cardFor(key)}>
            {/* The step's cards, for a link to the step's first. */}
            <div data-report-step={entry.step.call_step_uuid}>
              <SectionCard
                id={reportCardId(
                  entry.step.call_step_uuid,
                  entry.kind === 'contribution'
                    ? entry.contribution.uuid
                    : undefined,
                )}
                title={entry.step.step_name}
                description={entry.step.step_description || undefined}
                actions={<ReportBadge entry={entry} withdrawn={gone} />}
              >
                <ReportBody
                  proposal={proposal}
                  entry={entry}
                  steps={steps}
                  tasks={tasks}
                  withdrawn={gone}
                  released={Boolean(released[key])}
                  onSubmitting={holdWhileSubmitting(key)}
                />
              </SectionCard>
            </div>
          </ReportCardContext.Provider>
        ))
      ) : (
        <EmptyState
          size="sm"
          title={translate('No reports to write')}
          message={translate(
            'You have no reports to write on this proposal now.',
          )}
        />
      )}
    </div>
  );
};
