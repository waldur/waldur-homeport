import { ProposalTeamCard } from 'waldur-proposals';
import { StepComponentProps } from 'waldur-wizard';

import { ProposalTeamSection } from '@/proposals/team/ProposalTeamSection';

/** The shared card around the portal's team section. */
export const ProposalTeamStep = ({ id, params = {} }: StepComponentProps) => (
  <ProposalTeamCard
    id={id}
    memberCount={params.values?.users?.length || 0}
    isCompleted={params.isCompleted}
    isRequired={params.isRequired}
    isOpen={params.isOpen}
    onToggle={params.onToggle}
  >
    <ProposalTeamSection
      scope={params.proposal}
      title={null}
      change={params.change}
      reviews={params.reviews}
    />
  </ProposalTeamCard>
);
