import { FC } from 'react';
import {
  ContributionApproval,
  proposalProposalsExtendContributionApproval,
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

interface ExtendApprovalDialogProps {
  resolve: {
    proposal: Pick<Proposal, 'uuid'>;
    approval: ContributionApproval;
    refetch?(): void;
  };
}

const validateDueAt = validateNewDeadline(null);

/** Gives one approver more time; the others keep their date. */
export const ExtendApprovalDialog: FC<ExtendApprovalDialogProps> = ({
  resolve: { proposal, approval, refetch },
}) => {
  const extend = useManagedMutation<any, any, string>({
    mutationFn: (due_at) =>
      proposalProposalsExtendContributionApproval({
        path: { uuid: proposal.uuid },
        body: {
          approval_uuid: approval.uuid,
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
  return (
    <ExtendDeadlineForm
      subtitle={translate(
        'Only this approver gets more time. The others keep their deadlines.',
      )}
      validate={validateDueAt}
      isPending={extend.isPending}
      onExtend={extend.mutate}
    >
      <PropertyList variant="summary">
        <PropertyItem
          label={translate('Approver')}
          value={approval.approver_name}
        />
        <PropertyItem
          label={translate('Current deadline')}
          value={propVal.date(approval.due_at, { precision: 'datetime' })}
        />
      </PropertyList>
    </ExtendDeadlineForm>
  );
};
