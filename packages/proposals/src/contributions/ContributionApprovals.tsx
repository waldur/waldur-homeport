import { FC, ReactNode } from 'react';
import { formatDate, formatDateTime, translate } from 'waldur-i18n-runtime';
import {
  ContributionApproval,
  proposalProposalsApproveContribution,
  StepContribution,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { AlertItem, Badge, BaseButton, useModal } from 'waldur-ui';

import { ProposalRef } from '../types';
import { proposalWorkflowStatesKey } from '../workflow/queries';

import {
  CommentedQuestion,
  currentApprovals,
  ownApproval,
  returnBeingRevised,
  returnedApprovals,
} from './approvals';
import { proposalContributionsKey } from './queries';
import { ReturnContributionDialog } from './ReturnContributionDialog';

const STATUS_VARIANTS = {
  pending: 'warning',
  approved: 'success',
  returned: 'danger',
  superseded: 'neutral',
} as const;

const approvalStatusLabel = (status: ContributionApproval['status']) =>
  ({
    pending: translate('Waiting'),
    approved: translate('Approved'),
    returned: translate('Returned'),
    superseded: translate('No longer needed'),
  })[status];

/** How an approver answered, or that the answer is awaited. */
export const ApprovalStatusBadge: FC<{
  status: ContributionApproval['status'];
  size?: 'sm';
}> = ({ status, size }) => (
  <Badge
    variant={STATUS_VARIANTS[status]}
    size={size}
    shape="pill"
    tone="outline"
  >
    {approvalStatusLabel(status)}
  </Badge>
);

const approverName = (approval: ContributionApproval) =>
  approval.is_own
    ? translate('You')
    : approval.approver_name || translate('Approver');

/** When it was answered, or is due. */
const approvalDate = (approval: ContributionApproval) =>
  approval.decided_at
    ? formatDate(approval.decided_at)
    : approval.status === 'pending' && approval.due_at
      ? translate('Due {date}', { date: formatDate(approval.due_at) })
      : null;

/** What an approver said when returning an earlier version. */
const ReturnedVersion: FC<{
  approval: ContributionApproval;
  questionTitle(uuid: string): string | undefined;
}> = ({ approval, questionTitle }) => (
  <div className="flex flex-col gap-1 rounded-lg bg-secondary p-3">
    <span className="text-quaternary text-xs">
      {translate('Returned {date} by {name}', {
        date: formatDateTime(approval.decided_at),
        name: approverName(approval),
      })}
    </span>
    <p className="mb-0 whitespace-pre-line">{approval.comment}</p>
    {approval.question_comments.map((note) => (
      <div key={note.question_uuid}>
        <div className="font-semibold">
          {questionTitle(note.question_uuid) || translate('Question')}
        </div>
        <p className="mb-0 whitespace-pre-line">{note.comment}</p>
      </div>
    ))}
  </div>
);

/**
 * Who approves the contribution and how each answered, with what was said
 * when an earlier version was returned. Nothing where nobody is asked, or
 * where the viewer may not know: the backend then lists none.
 */
export const ContributionApprovals: FC<{
  contribution: StepContribution;
  /** The questions of the form, to name those commented on. */
  questions?: CommentedQuestion[];
  /** What the viewer may do with one approval, such as giving more time. */
  renderAction?(approval: ContributionApproval): ReactNode;
}> = ({ contribution, questions = [], renderAction }) => {
  const current = currentApprovals(contribution);
  // What the author is asked to change now is said by the notice of the
  // reopening and beside the questions: here only what came before it.
  const answered = returnBeingRevised(contribution);
  const returned = returnedApprovals(contribution).filter(
    (approval) => approval !== answered,
  );
  if (!current.length && !returned.length) return null;
  const questionTitle = (uuid: string) =>
    questions.find((question) => question.uuid === uuid)?.description;
  return (
    <section
      aria-label={translate('Approvals')}
      className="flex flex-col gap-2.5"
      data-testid="contribution-approvals"
    >
      {current.length > 0 && (
        <>
          <h6 className="mb-0">
            {translate('{approved} of {total} approved', {
              approved: current.filter(({ status }) => status === 'approved')
                .length,
              total: current.filter(({ status }) => status !== 'superseded')
                .length,
            })}
          </h6>
          <ul className="mb-0 flex list-none flex-col gap-1.5 p-0">
            {current.map((approval) => (
              <li
                key={approval.uuid}
                className="flex flex-wrap items-center gap-2.5"
              >
                <span>{approverName(approval)}</span>
                <ApprovalStatusBadge status={approval.status} size="sm" />
                <span className="text-quaternary text-xs">
                  {approvalDate(approval)}
                </span>
                {renderAction?.(approval)}
              </li>
            ))}
          </ul>
        </>
      )}
      {returned.length > 0 && (
        <>
          <h6 className="mb-0">{translate('Earlier versions returned')}</h6>
          {returned.map((approval) => (
            <ReturnedVersion
              key={approval.uuid}
              approval={approval}
              questionTitle={questionTitle}
            />
          ))}
        </>
      )}
    </section>
  );
};

/**
 * What an approver is asked, with the two answers: approve the contribution
 * as it stands, or return it with comments. Nothing for anyone else, or once
 * they answered.
 */
export const ApproveContributionActions: FC<{
  proposal: ProposalRef;
  contribution: StepContribution;
  title: string;
  questions: CommentedQuestion[];
  /** Why nothing may be changed now: the call is archived, say. */
  disabledReason?: string;
  refetch?(): void;
}> = ({
  proposal,
  contribution,
  title,
  questions,
  disabledReason,
  refetch,
}) => {
  const { openDialog } = useModal();
  const approve = useManagedMutation<any, unknown, void>({
    mutationFn: () =>
      proposalProposalsApproveContribution({
        path: { uuid: proposal.uuid },
        body: { contribution_uuid: contribution.uuid },
      }),
    confirmation: {
      title: translate('Approve: {name}', { name: title }),
      body: translate(
        'You agree with it as it stands. Your approval cannot be taken back.',
      ),
      options: { positiveButton: translate('Approve') },
    },
    successMessage: translate('You approved it.'),
    errorMessage: translate('Unable to approve the contribution.'),
    closeModal: false,
    refetch,
    invalidateQueries: [
      { queryKey: proposalContributionsKey(proposal.uuid) },
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
    ],
  });
  if (!contribution.can_approve) return null;
  const dueAt = ownApproval(contribution)?.due_at;
  return (
    <AlertItem
      variant="info"
      type="floating"
      data-testid="approve-contribution"
      title={translate('Your approval is needed')}
      body={[
        translate(
          'Read it and approve it, or return it with comments on what should change.',
        ),
        dueAt
          ? translate('Due {date}.', { date: formatDateTime(dueAt) })
          : null,
      ]
        .filter(Boolean)
        .join(' ')}
      actions={
        <>
          <BaseButton
            variant="tertiary"
            size="sm"
            label={translate('Return with comments')}
            disabled={Boolean(disabledReason) || approve.isPending}
            disabledReason={
              disabledReason ??
              (approve.isPending
                ? translate('Your approval is being saved.')
                : undefined)
            }
            onClick={() =>
              openDialog(ReturnContributionDialog, {
                resolve: { proposal, contribution, title, questions, refetch },
              })
            }
          />
          <BaseButton
            variant="primary"
            size="sm"
            label={translate('Approve')}
            pending={approve.isPending}
            disabled={Boolean(disabledReason)}
            disabledReason={disabledReason}
            onClick={() => approve.mutate(undefined)}
          />
        </>
      }
    />
  );
};
