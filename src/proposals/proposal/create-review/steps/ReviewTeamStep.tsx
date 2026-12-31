import { StepComponentProps } from 'waldur-wizard';

import { translate } from '@/i18n';
import { ProposalTeamSection } from '@/proposals/team/ProposalTeamSection';
import { Proposal, ProposalReview } from '@/proposals/types';

export const ReviewTeamStep = (props: StepComponentProps) => {
  const proposal: Proposal = props.params.proposal;
  const onAddCommentClick = props.params?.onAddCommentClick;
  const reviews: ProposalReview[] = props.params?.reviews;
  const readOnlyMode = props.params?.readOnly;

  return (
    <ProposalTeamSection
      id={props.id}
      scope={proposal}
      title={translate('Project team')}
      reviews={reviews}
      onAddCommentClick={onAddCommentClick}
      readOnlyMode={readOnlyMode}
    />
  );
};
