import { FC, PropsWithChildren } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { AccordionCard } from 'waldur-ui';

import { StepHeaderContent } from '../applicationForm/StepHeaderContent';

interface ProposalTeamCardProps {
  id?: string;
  memberCount: number;
  isCompleted?: boolean;
  isRequired?: boolean;
  isOpen?: boolean;
  onToggle?(isOpen: boolean): void;
}

/** The team of an application being filled in, around its team section. */
export const ProposalTeamCard: FC<PropsWithChildren<ProposalTeamCardProps>> = ({
  id,
  memberCount,
  isCompleted,
  isRequired,
  isOpen,
  onToggle,
  children,
}) => (
  <AccordionCard
    id={id}
    title={translate('Project team')}
    subtitle={translate('Team members and their roles in the project.')}
    isOpen={isOpen}
    onToggle={onToggle}
    actions={
      <StepHeaderContent
        isCompleted={isCompleted}
        isRequired={isRequired}
        metadata={
          memberCount > 0
            ? memberCount === 1
              ? translate('{count} member', { count: memberCount })
              : translate('{count} members', { count: memberCount })
            : undefined
        }
      />
    }
  >
    {children}
  </AccordionCard>
);
