import { FC } from 'react';

import { ProjectDetailsCard } from 'waldur-proposals';
import { StepComponentProps } from 'waldur-wizard';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import { isOnProposalTeam } from '@/proposals/team/teamRules';
import { useUser } from '@/workspace/hooks';

import { useConfirmApplicantChange } from '../actingForApplicant';
import { FieldReviewComments } from '../create-review/FieldReviewComments';

/** The reviewers' comment on each field. */
const COMMENT_FIELDS: Record<string, string> = {
  name: 'comment_project_title',
  project_summary: 'comment_project_summary',
  description: 'comment_project_description',
  supporting_documentation: 'comment_project_supporting_documentation',
};

/**
 * The shared card, with what the portal adds to it: reviewers' comments, and
 * asking first when the proposal is changed for its applicant.
 */
export const ProjectDetailsStep: FC<StepComponentProps> = ({ id, params }) => {
  const { proposal, call, reviews } = params;
  const user = useUser();
  const confirmChange = useConfirmApplicantChange(proposal);
  return (
    <ProjectDetailsCard
      id={id}
      proposal={proposal}
      call={call}
      scienceDomainsEnabled={isFeatureVisible(ProjectFeatures.science_domain)}
      values={params.values}
      isOwnProject={isOnProposalTeam(user, proposal)}
      isCompleted={params.isCompleted}
      isRequired={params.isRequired}
      isOpen={params.isOpen}
      onToggle={params.onToggle}
      renderAfter={(field) => (
        <FieldReviewComments
          reviews={reviews}
          fieldName={COMMENT_FIELDS[field]}
        />
      )}
      refusedDocuments={params.refusedDocuments}
      confirmRemoval={confirmChange}
      refetch={params.refetch}
    />
  );
};
