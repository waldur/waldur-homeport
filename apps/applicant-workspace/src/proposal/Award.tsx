import { useQuery } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import {
  AllocationDecisionComment,
  AWARDED_RESOURCES_SECTION_ID,
  AwardComparison,
  awardDiffers,
  AwardedDurationItem,
  AwardedResourcesTable,
  fetchProposalWorkflowStates,
  hasReleasedAllocationDecision,
  proposalWorkflowStatesKey,
  sectionOpenProps,
  useAwardComparison,
  useSectionOpenState,
} from 'waldur-proposals';
import { AccordionCard, TextLink } from 'waldur-ui';

import { projectUrl } from '../links';

import { useProposalSettings } from './settings';

/** The award set against the request, once it is released to the applicant:
 * not asked for before that, nor while the decision waits for the round's
 * results. */
export const useReleasedAward = (proposal: Proposal) => {
  const { presentation } = useProposalSettings();
  const { data: steps } = useQuery({
    queryKey: proposalWorkflowStatesKey(proposal.uuid),
    queryFn: () => fetchProposalWorkflowStates(proposal.uuid),
  });
  const released = hasReleasedAllocationDecision(proposal, steps);
  const comparison = useAwardComparison(
    proposal.uuid,
    released,
    presentation.currency,
  );
  const { awards, rows } = comparison;
  // A query not asked any more still hands back what it read before.
  const awarded = (released && awards.data) || [];
  return {
    comparison,
    awarded,
    awardRows: awarded.length ? rows : undefined,
    isLoading: awards.isLoading,
    isShown: released && (awards.isError || awarded.length > 0),
  };
};

/** What the proposal was awarded, with the answer to it below. */
export const AwardCard = ({
  proposal,
  comparison,
  answer,
}: {
  proposal: Proposal;
  comparison: AwardComparison;
  /** Accepting or declining it, while it waits for that. */
  answer: ReactNode;
}) => {
  const openState = useSectionOpenState();
  return (
    <AccordionCard
      id={AWARDED_RESOURCES_SECTION_ID}
      title={translate('Awarded resources')}
      subtitle={translate(
        'What the allocation decision granted, beside the request.',
      )}
      actions={
        awardDiffers(comparison.rows ?? []) ? (
          <span className="text-warning font-semibold text-xs whitespace-nowrap">
            {translate('Differs from the request')}
          </span>
        ) : undefined
      }
      {...sectionOpenProps(openState, AWARDED_RESOURCES_SECTION_ID, true)}
    >
      {proposal.state === 'accepted' ? (
        <>
          <AllocationDecisionComment
            proposalUuid={proposal.uuid}
            className="mb-4"
          />
          {proposal.project ? (
            <p className="mb-4">
              <TextLink to={projectUrl(proposal.project)}>
                {translate('Open the project in the portal')}
              </TextLink>
            </p>
          ) : null}
        </>
      ) : null}
      <AwardedDurationItem proposal={proposal} />
      <AwardedResourcesTable
        proposalUuid={proposal.uuid}
        comparison={comparison}
      />
      <div className="mt-4 sm:max-w-md empty:hidden">{answer}</div>
    </AccordionCard>
  );
};
