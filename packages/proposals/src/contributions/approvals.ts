import {
  ContributionApproval,
  ProposalWorkflowStepInstance,
  StepContribution,
  TechnicalAssessmentAnswer,
} from 'waldur-js-client';

/** A question of the step's form, as an approver comments on it. */
export interface CommentedQuestion {
  uuid: string;
  description: string;
}

/** The questions a contribution's answers were given to. */
export const answeredQuestions = (
  answers?: TechnicalAssessmentAnswer[] | null,
): CommentedQuestion[] =>
  (answers ?? []).map((answer) => ({
    uuid: answer.question_uuid,
    description: answer.question_description,
  }));

type Approved = Pick<StepContribution, 'approvals'>;

/** The approvals of the contribution as it stands, not of a version since
 * returned. */
export const currentApprovals = (contribution: Approved) =>
  (contribution.approvals ?? []).filter((approval) => approval.is_current);

/** The approvals returned with comments, the latest first. */
export const returnedApprovals = (contribution: Approved) =>
  (contribution.approvals ?? [])
    .filter((approval) => approval.status === 'returned')
    .sort((a, b) => (b.decided_at ?? '').localeCompare(a.decided_at ?? ''));

/** The approval asked of the viewer for the contribution as it stands. */
export const ownApproval = (contribution: Approved) =>
  currentApprovals(contribution).find((approval) => approval.is_own);

/** Whether the submitted contribution still waits for an approval. */
export const awaitsApproval = (
  contribution: Pick<StepContribution, 'approvals' | 'status'>,
  step: Pick<ProposalWorkflowStepInstance, 'status'>,
) =>
  step.status === 'active' &&
  contribution.status === 'submitted' &&
  currentApprovals(contribution).some(
    (approval) => approval.status === 'pending',
  );

/**
 * The return the author answers by revising the contribution now; none when
 * the call managers reopened it, rather than an approver.
 */
export const returnBeingRevised = (
  contribution: Pick<StepContribution, 'approvals' | 'reopening'>,
): ContributionApproval | undefined => {
  const { reopening } = contribution;
  if (!reopening?.is_being_revised) return undefined;
  const latest = returnedApprovals(contribution)[0];
  return latest?.comment === reopening.message ? latest : undefined;
};

/**
 * What the approver who returned the contribution said about single
 * questions of its form, by question, while its author revises it.
 */
export const questionNotes = (
  contribution: Pick<StepContribution, 'approvals' | 'reopening'> | undefined,
): Record<string, string> =>
  Object.fromEntries(
    (
      (contribution && returnBeingRevised(contribution)?.question_comments) ??
      []
    ).map((note) => [note.question_uuid, note.comment]),
  );
