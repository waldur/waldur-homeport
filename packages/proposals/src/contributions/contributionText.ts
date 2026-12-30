import { translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';

/** The states a contribution is filled in and submitted from. */
export const OPEN_CONTRIBUTION_STATUSES: ReadonlyArray<
  StepContribution['status']
> = ['pending', 'accepted'];

/**
 * Whether work on the step's contribution still goes on: while the step
 * runs, or, once it is completed, while the contribution is reopened for
 * changes.
 */
export const isContributionWorkOpen = (
  step: Pick<ProposalWorkflowStepInstance, 'status'>,
  contribution: Pick<StepContribution, 'reopening'>,
) =>
  step.status === 'active' ||
  (step.status === 'completed' &&
    Boolean(contribution.reopening?.is_being_revised));

/** Whether the contribution can still be filled in, by whoever may. */
export const isContributionOpen = (
  step: Pick<ProposalWorkflowStepInstance, 'status'>,
  contribution: Pick<StepContribution, 'status' | 'reopening'>,
) =>
  OPEN_CONTRIBUTION_STATUSES.includes(contribution.status) &&
  isContributionWorkOpen(step, contribution);

/**
 * An assessed offering's name, telling a further assessment of it from the
 * offering's own.
 */
export const assessedOfferingName = (assessment: {
  offering_name?: string | null;
  is_additional?: boolean;
}): string => {
  const offering = assessment.offering_name || translate('Contribution');
  return assessment.is_additional
    ? translate('{offering} (additional assessment)', { offering })
    : offering;
};

/** The card's title: the offering a per-offering slot assesses, else its person. */
export const contributionTitle = (contribution: StepContribution): string =>
  contribution.is_per_offering
    ? assessedOfferingName(contribution)
    : contribution.contributor_full_name || translate('Contribution');

/** Who holds a handed-on contribution, as its contributor reads it. */
export const delegationLine = (
  contribution: StepContribution,
): string | null => {
  if (!contribution.delegate_full_name) return null;
  if (contribution.can_accept) {
    return translate('Handed to you; accept it to fill it in.');
  }
  return contribution.status === 'pending'
    ? translate('Handed to {name}, awaiting their answer', {
        name: contribution.delegate_full_name,
      })
    : translate('Handed to {name}', {
        name: contribution.delegate_full_name,
      });
};

/**
 * Whether a proposal's page lists ``contribution`` with its step's. A
 * reviewer's contribution is their review, shown as such; a slot taken out
 * of the work before anything was submitted is no work -- except one paused
 * on a running step, which may yet resume.
 */
export const isContributionListed = (
  contribution: Pick<
    StepContribution,
    'review_uuid' | 'status' | 'submitted_at'
  >,
  stepActive: boolean,
): boolean =>
  !contribution.review_uuid &&
  !(
    ['withdrawn', 'expired', 'declined'].includes(contribution.status) &&
    !contribution.submitted_at &&
    !(contribution.status === 'expired' && stepActive)
  );
