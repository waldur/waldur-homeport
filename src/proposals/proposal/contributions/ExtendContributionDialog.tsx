import { FC, useMemo } from 'react';
import {
  proposalProposalsExtendContribution,
  StepContribution,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

import { validateNewDeadline } from './contributionDeadlines';
import { ExtendDeadlineForm } from './ExtendDeadlineForm';
import { proposalContributionsKey } from './queries';

interface ExtendContributionDialogProps {
  resolve: {
    proposal: Pick<Proposal, 'uuid'>;
    contribution: StepContribution;
    /** Whose contribution it is: the person, or the offering. */
    title: string;
    refetch?(): void;
  };
}

/** Gives one contribution more time than its step; the others keep theirs. */
export const ExtendContributionDialog: FC<ExtendContributionDialogProps> = ({
  resolve: { proposal, contribution, title, refetch },
}) => {
  const extend = useManagedMutation<any, any, string>({
    mutationFn: (due_at) =>
      proposalProposalsExtendContribution({
        path: { uuid: proposal.uuid },
        body: {
          contribution_uuid: contribution.uuid,
          due_at,
        },
      }),
    successMessage: translate('Deadline extended successfully.'),
    errorMessage: translate('Failed to extend deadline.'),
    refetch,
    invalidateQueries: [
      { queryKey: proposalContributionsKey(proposal.uuid) },
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
    ],
  });
  const validate = useMemo(
    () => validateNewDeadline(contribution.step_deadline),
    [contribution.step_deadline],
  );

  return (
    <ExtendDeadlineForm
      subtitle={translate(
        'Only this contribution gets more time. The others keep their deadlines.',
      )}
      validate={validate}
      isPending={extend.isPending}
      onExtend={extend.mutate}
    >
      <PropertyList variant="summary">
        <PropertyItem
          label={
            contribution.is_per_offering
              ? translate('Offering')
              : translate('Contributor')
          }
          value={title}
        />
        <PropertyItem
          label={translate('Step deadline')}
          value={propVal.date(contribution.step_deadline, {
            precision: 'datetime',
          })}
        />
        {contribution.is_extended && (
          <PropertyItem
            label={translate('Current deadline')}
            value={propVal.date(contribution.due_at, {
              precision: 'datetime',
            })}
          />
        )}
      </PropertyList>
    </ExtendDeadlineForm>
  );
};
