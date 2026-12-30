import {
  ArrowCounterClockwiseIcon,
  CalendarPlusIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { FC, useMemo, useState } from 'react';
import {
  AwardedResource,
  ProposalRun,
  ProposalWorkflowStepInstance,
  RequestedResource,
  StepContribution,
  StepContributionWithAnswers,
} from 'waldur-js-client';

import {
  answeredQuestions,
  ApproveContributionActions,
  contributionAccess,
  ContributionApprovals,
  ContributionDetails,
  ContributionRowActions,
  ContributionRowFooter,
  contributionTitle,
  questionNotes,
  StepAnswerList,
  StepContributionsTable,
} from 'waldur-proposals';
import { AccordionCard, BaseButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useArchivedCallReason } from '@/proposals/archivedCall';
import { useAwardedResources } from '@/proposals/awardedResources';
import { Proposal } from '@/proposals/types';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useUser } from '@/workspace/hooks';

import { isResponseStep } from '../inputs/queries';
import { useProposalRuns } from '../postAwardQueries';
import { sectionOpenProps, useSectionOpenState } from '../sectionOpen';
import { StepChecklistSection } from '../StepChecklistSection';

import { hasDeadlineToExtend } from './contributionDeadlines';
import {
  useProposalContributions,
  useStepContributionAnswers,
} from './queries';
import { reopeningMode } from './reopening';
import { RunAskedOfOffering } from './RunAskedOfOffering';
import { useOverseesContributions } from './useOverseesContributions';

const ReopenContributionDialog = lazyComponent(() =>
  import('./ReopenContributionDialog').then((module) => ({
    default: module.ReopenContributionDialog,
  })),
);

const ExtendApprovalDialog = lazyComponent(() =>
  import('./ExtendApprovalDialog').then((module) => ({
    default: module.ExtendApprovalDialog,
  })),
);

const ExtendContributionDialog = lazyComponent(() =>
  import('./ExtendContributionDialog').then((module) => ({
    default: module.ExtendContributionDialog,
  })),
);

interface ContributionUi {
  editing?: boolean;
  unlocked?: boolean;
}

interface ContributionCardProps {
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
  answers?: StepContributionWithAnswers;
  /** The proposal's steps, to tell whether it still stands in this one's stage. */
  workflowStates?: ProposalWorkflowStepInstance[];
  /** What the proposal asks of the contribution's offering, when it is one
   *  offering's to make. */
  requested?: RequestedResource[];
  /** The extension or final report the step belongs to, with what the
   *  offering was awarded: what the run asks replaces the request. */
  run?: ProposalRun;
  awarded?: AwardedResource[];
  refetch?(): void;
  /** Whether the form is open, and whether an outsider unlocked the row:
   *  set from the row's actions menu, read in its details. */
  ui: ContributionUi;
  setUi(ui: ContributionUi): void;
}

/**
 * How the viewer may reopen a submitted contribution, if they may: whoever
 * oversees it. The backend decides again.
 */
const useReopeningMode = (
  proposal: Proposal,
  step: ProposalWorkflowStepInstance,
  contribution: StepContribution,
  workflowStates: ProposalWorkflowStepInstance[] | undefined,
) => {
  const oversees = useOverseesContributions(proposal);
  return oversees &&
    contribution.status === 'submitted' &&
    !contribution.review_uuid
    ? reopeningMode(
        proposal,
        step,
        workflowStates ?? [step],
        contribution.stands,
      )
    : null;
};

const ContributionRowDetails: FC<ContributionCardProps> = ({
  proposal,
  step,
  contribution,
  answers,
  requested,
  run,
  awarded,
  refetch,
  ui,
  setUi,
}) => {
  const archived = useArchivedCallReason(step);
  const { openDialog } = useModal();
  const viewer = useUser();
  const oversees = useOverseesContributions(proposal);
  const unlocked = Boolean(ui.unlocked);
  const { fillable } = contributionAccess({
    step,
    contribution,
    viewer,
    unlocked,
  });
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  // Submitting closes the form: what was answered is shown read-only.
  const showForm = Boolean(ui.editing) && hasForm && fillable;
  const questions = answeredQuestions(answers?.answers);

  return (
    <ContributionDetails
      step={step}
      contribution={contribution}
      requested={requested}
      asked={
        run && awarded ? (
          <RunAskedOfOffering
            offeringName={contributionTitle(contribution)}
            run={run}
            awarded={awarded}
          />
        ) : undefined
      }
      fillable={fillable}
    >
      {!showForm && <StepAnswerList answers={answers?.answers} />}

      {showForm && (
        <StepChecklistSection
          proposal={proposal}
          step={step}
          canEdit={fillable}
          contributionUuid={contribution.uuid}
          notes={questionNotes(contribution)}
          embedded
        />
      )}

      <ContributionApprovals
        contribution={contribution}
        questions={questions}
        renderAction={(approval) =>
          oversees &&
          step.status === 'active' &&
          approval.status === 'pending' ? (
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Extend deadline')}
              disabled={!!archived}
              disabledReason={archived}
              onClick={() =>
                openDialog(ExtendApprovalDialog, {
                  resolve: { proposal, approval, refetch },
                })
              }
            />
          ) : null
        }
      />
      <ApproveContributionActions
        proposal={proposal}
        contribution={contribution}
        title={step.step_name}
        questions={questions}
        disabledReason={archived || undefined}
        refetch={refetch}
      />

      {/* The form's own buttons stay with it; the row's other actions are
          in its menu. */}
      <ContributionRowFooter
        proposal={proposal}
        step={step}
        contribution={contribution}
        viewer={viewer}
        unlocked={unlocked}
        onUnlockedChange={(next) => setUi({ ...ui, unlocked: next })}
        disabledReason={archived || undefined}
        refetch={refetch}
        formAction={
          hasForm && (
            <BaseButton
              variant="tertiary"
              label={
                ui.editing ? translate('Close form') : translate('Fill in form')
              }
              iconNode={<PencilSimpleIcon weight="bold" />}
              onClick={() => setUi({ ...ui, editing: !ui.editing })}
              disabled={!!archived}
              disabledReason={archived}
            />
          )
        }
      />
    </ContributionDetails>
  );
};

/** The contribution's actions, in its row's menu: the shared ones, and
 *  those of whoever oversees it. */
const RowActions: FC<
  Pick<
    ContributionCardProps,
    'proposal' | 'step' | 'contribution' | 'workflowStates' | 'refetch' | 'ui'
  >
> = ({ proposal, step, contribution, workflowStates, refetch, ui }) => {
  const archived = useArchivedCallReason(step);
  const { openDialog } = useModal();
  const viewer = useUser();
  const oversees = useOverseesContributions(proposal);
  const reopening = useReopeningMode(
    proposal,
    step,
    contribution,
    workflowStates,
  );
  const title = contributionTitle(contribution);
  // An applicant's step is given more time as a whole, not per contribution.
  const canExtend =
    oversees &&
    step.status === 'active' &&
    step.kind !== 'applicant_action' &&
    hasDeadlineToExtend(contribution);
  const disabled = Boolean(archived);
  const tooltip = archived || undefined;
  return (
    <ContributionRowActions
      proposal={proposal}
      step={step}
      contribution={contribution}
      viewer={viewer}
      unlocked={ui.unlocked}
      disabledReason={tooltip}
      refetch={refetch}
    >
      {canExtend && (
        <ActionItem
          title={translate('Extend deadline')}
          iconNode={<CalendarPlusIcon weight="bold" />}
          action={() =>
            openDialog(ExtendContributionDialog, {
              resolve: { proposal, contribution, title, refetch },
            })
          }
          disabled={disabled}
          tooltip={tooltip}
        />
      )}
      {reopening && (
        <ActionItem
          title={translate('Request changes')}
          iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
          action={() =>
            openDialog(ReopenContributionDialog, {
              resolve: {
                proposal,
                step,
                contributionUuid: contribution.uuid,
                title,
                revision: reopening === 'revision',
                assessment: contribution,
                refetch,
              },
            })
          }
          disabled={disabled}
          tooltip={tooltip}
        />
      )}
    </ContributionRowActions>
  );
};

const StepContributions: FC<{
  proposal: Proposal;
  step: ProposalWorkflowStepInstance;
  contributions: StepContribution[];
  workflowStates?: ProposalWorkflowStepInstance[];
  refetch?(): void;
}> = ({ proposal, step, contributions, workflowStates, refetch }) => {
  const openState = useSectionOpenState();
  // Per row: its form open, an outsider's actions unlocked.
  const [uiByUuid, setUiByUuid] = useState<Record<string, ContributionUi>>({});
  const uiOf = (uuid: string) => uiByUuid[uuid] ?? {};
  const setUiOf = (uuid: string) => (ui: ContributionUi) =>
    setUiByUuid((current) => ({ ...current, [uuid]: ui }));
  const hasForm = Boolean(step.checklist_status?.has_checklist);
  const { data: answers } = useStepContributionAnswers(
    proposal.uuid,
    step.call_step_uuid,
    hasForm,
  );
  // A per-offering step shows each card what its offering was asked for:
  // in the evaluation, the proposal's request; in an extension or final
  // report, what the run asks set against what was awarded.
  const runStep = Boolean(step.per_requested_offering && step.run_uuid);
  const { data: resourceRows } = useProposalResourceRows(
    step.per_requested_offering && !runStep ? proposal.uuid : '',
  );
  const { data: runs } = useProposalRuns(proposal.uuid, runStep);
  const { data: awards } = useAwardedResources(proposal.uuid, runStep);
  const run = runStep
    ? runs?.find((candidate) => candidate.uuid === step.run_uuid)
    : undefined;
  const requestedByOffering = useMemo(() => {
    const byOffering = new Map<string, RequestedResource[]>();
    for (const row of (resourceRows ?? []) as RequestedResource[]) {
      const key = row.requested_offering?.uuid;
      if (key) {
        byOffering.set(key, [...(byOffering.get(key) ?? []), row]);
      }
    }
    return byOffering;
  }, [resourceRows]);
  const awardedByOffering = useMemo(() => {
    const byOffering = new Map<string, AwardedResource[]>();
    for (const item of awards ?? []) {
      const key = item.requested_offering?.uuid;
      if (key) {
        byOffering.set(key, [...(byOffering.get(key) ?? []), item]);
      }
    }
    return byOffering;
  }, [awards]);
  // Nobody picks on an archived call.
  const archived = useArchivedCallReason(step);
  return (
    <AccordionCard
      id={`step-contributions-${step.call_step_uuid}`}
      title={translate('{step}: contributions', { step: step.step_name })}
      subtitle={
        step.per_requested_offering
          ? contributions.some((contribution) => contribution.is_additional)
            ? translate(
                'One contribution per requested offering, filled by its team, decides, unless one of its additional assessments is picked instead.',
              )
            : translate(
                'One contribution per requested offering, filled by its team.',
              )
          : step.contributors_lead_only
            ? translate('One contribution, written by the lead of the role.')
            : translate('One contribution per contributor.')
      }
      {...sectionOpenProps(
        openState,
        `step-contributions-${step.call_step_uuid}`,
        true,
      )}
    >
      <StepContributionsTable
        contributions={contributions}
        step={step}
        canPick={!archived}
        renderDetails={(contribution) => (
          <ContributionRowDetails
            proposal={proposal}
            step={step}
            contribution={contribution}
            answers={answers?.[contribution.uuid]}
            requested={
              contribution.requested_offering_uuid
                ? requestedByOffering.get(contribution.requested_offering_uuid)
                : undefined
            }
            run={run}
            awarded={
              run && awards && contribution.requested_offering_uuid
                ? (awardedByOffering.get(
                    contribution.requested_offering_uuid,
                  ) ?? [])
                : undefined
            }
            refetch={refetch}
            ui={uiOf(contribution.uuid)}
            setUi={setUiOf(contribution.uuid)}
          />
        )}
        renderActions={(contribution) => (
          <RowActions
            proposal={proposal}
            step={step}
            contribution={contribution}
            workflowStates={workflowStates}
            refetch={refetch}
            ui={uiOf(contribution.uuid)}
          />
        )}
      />
    </AccordionCard>
  );
};

/**
 * The steps with contribution cards on the proposal, in workflow order, each
 * with the contributions shown on it. A step listed nowhere here has no card.
 */
export const groupContributionsByStep = (
  contributions: StepContribution[] | undefined,
  workflowStates: ProposalWorkflowStepInstance[] | undefined,
  hiddenStepUuids?: string[],
) => {
  const activeSteps = new Set(
    (workflowStates ?? [])
      .filter((step) => step.status === 'active')
      .map((step) => step.call_step_uuid),
  );
  const byStep = new Map<string, StepContribution[]>();
  for (const contribution of (contributions ?? []).filter(
    (contribution) =>
      // A reviewer's contribution is their review, shown as such; a slot
      // taken out of the work before anything was submitted is no work --
      // except one paused on a running step, which may yet resume.
      !contribution.review_uuid &&
      !(
        ['withdrawn', 'expired', 'declined'].includes(contribution.status) &&
        !contribution.submitted_at &&
        !(
          contribution.status === 'expired' &&
          activeSteps.has(contribution.call_step_uuid)
        )
      ),
  )) {
    const list = byStep.get(contribution.call_step_uuid) ?? [];
    list.push(contribution);
    byStep.set(contribution.call_step_uuid, list);
  }
  return (workflowStates ?? [])
    .filter(
      (step) =>
        byStep.has(step.call_step_uuid) &&
        !hiddenStepUuids?.includes(step.call_step_uuid) &&
        // A response step's form is shown with what it responds to.
        !isResponseStep(step),
    )
    .map((step) => ({
      step,
      contributions: byStep.get(step.call_step_uuid),
    }));
};

interface StepContributionsSectionProps {
  proposal: Proposal;
  workflowStates: ProposalWorkflowStepInstance[] | undefined;
  /** Steps shown elsewhere on the page, as what a later step reads. */
  hiddenStepUuids?: string[];
  refetch?(): void;
}

/**
 * The work done inside the proposal's steps, one card per contribution -- per
 * requested offering or per person -- with its form, outcome and conditions.
 * A contributor fills and submits their own card here; everyone else sees
 * what the backend lets them read.
 */
export const StepContributionsSection: FC<StepContributionsSectionProps> = ({
  proposal,
  workflowStates,
  hiddenStepUuids,
  refetch,
}) => {
  const { data: contributions } = useProposalContributions(proposal.uuid);

  const groups = useMemo(
    () =>
      groupContributionsByStep(contributions, workflowStates, hiddenStepUuids),
    [contributions, workflowStates, hiddenStepUuids],
  );

  if (!groups.length) {
    return null;
  }
  return (
    <>
      {groups.map(({ step, contributions: stepContributions }) => (
        <StepContributions
          key={step.call_step_uuid}
          proposal={proposal}
          step={step}
          contributions={stepContributions}
          workflowStates={workflowStates}
          refetch={refetch}
        />
      ))}
    </>
  );
};
