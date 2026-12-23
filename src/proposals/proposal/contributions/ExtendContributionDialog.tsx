import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  proposalProposalsExtendContribution,
  StepContribution,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { DateTimeGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';
import { Proposal } from '@/proposals/types';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

import { validateNewDeadline } from './contributionDeadlines';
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

interface FormValues {
  due_at: string;
}

/** Gives one contribution more time than its step; the others keep theirs. */
export const ExtendContributionDialog: FC<ExtendContributionDialogProps> = ({
  resolve: { proposal, contribution, title, refetch },
}) => {
  const extend = useManagedMutation<any, any, FormValues>({
    mutationFn: ({ due_at }) =>
      proposalProposalsExtendContribution({
        path: { uuid: proposal.uuid },
        body: {
          contribution_uuid: contribution.uuid,
          due_at: new Date(due_at).toISOString(),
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
    <Form<FormValues>
      onSubmit={(values) => extend.mutate(values)}
      render={({ handleSubmit, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Extend deadline')}
            subtitle={translate(
              'Only this contribution gets more time. The others keep their deadlines.',
            )}
            footer={
              <>
                <CloseDialogButton disabled={extend.isPending} />
                <SubmitButton
                  submitting={extend.isPending}
                  disabled={invalid}
                  label={translate('Save')}
                />
              </>
            }
          >
            <PropertyList variant="summary" className="mb-5">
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
            <DateTimeGroup
              name="due_at"
              label={translate('New deadline')}
              required
              validate={validate}
              minDate="today"
              placeholder={translate('Select date and time...')}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
