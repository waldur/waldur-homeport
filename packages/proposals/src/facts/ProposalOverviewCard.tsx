import { FC, PropsWithChildren, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { PropertyList, StepCard } from 'waldur-ui';

import { useRequestPresentation } from '../requests/requestPresentation';

import { useProjectDuration } from './projectDuration';
import {
  CallNameRow,
  CreatedByRow,
  ProjectDurationRow,
  RoundDeadlineRow,
  RoundReferenceRow,
} from './ProposalFactRows';

interface ProposalOverviewCardProps {
  id?: string;
  proposal: Proposal;
  /** The call's name, where the page links it. */
  callName?: ReactNode;
  /** The round's name, where the page links it. */
  roundName?: ReactNode;
  /** Buttons on the title row. */
  actions?: ReactNode;
}

/**
 * The "Details overview" of a proposal: its call, round, duration and author.
 * Rows a page adds (`children`) follow in the same grid. The call is left out
 * where the deployment does not name calls (`RequestPresentationProvider`).
 */
export const ProposalOverviewCard: FC<
  PropsWithChildren<ProposalOverviewCardProps>
> = ({
  id,
  proposal,
  callName = proposal.call_name,
  roundName = proposal.round?.name,
  actions,
  children,
}) => {
  const { callVocabulary } = useRequestPresentation();
  const duration = useProjectDuration(proposal);
  return (
    <StepCard id={id} title={translate('Details overview')} actions={actions}>
      <PropertyList
        variant="summary"
        termWidth="md"
        className="grid grid-cols-[repeat(auto-fit,minmax(max(min(380px,100%),calc((100%_-_20px)/2)),1fr))] gap-x-5 text-sm"
      >
        {callVocabulary && <CallNameRow name={callName} />}
        <RoundDeadlineRow
          round={proposal.round}
          callVocabulary={callVocabulary}
        />
        {callVocabulary && <RoundReferenceRow name={roundName} />}
        <ProjectDurationRow
          duration={duration}
          chosen={Boolean(proposal.requested_duration_months)}
          callVocabulary={callVocabulary}
        />
        <CreatedByRow proposal={proposal} />
        {children}
      </PropertyList>
    </StepCard>
  );
};
