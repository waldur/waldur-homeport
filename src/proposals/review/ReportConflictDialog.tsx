import { WarningOctagonIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  CoiSeverityLevel,
  CoiTypeEnum,
  ProposalRoleAssignment,
  proposalRoleAssignmentsReportConflict,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { SelectGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { COI_TYPE_OPTIONS } from '@/proposals/update/coi-settings/COISettingsSection';

export interface ReportConflictFormValues {
  coi_type: CoiTypeEnum;
  description: string;
  severity?: CoiSeverityLevel | null;
}

const getSeverityOptions = (): Array<{
  value: CoiSeverityLevel;
  label: string;
}> => [
  { value: 'real', label: translate('Real') },
  { value: 'apparent', label: translate('Apparent') },
  { value: 'potential', label: translate('Potential') },
];

/** The request body: severity only when the evaluator chose one, so the
 * call's handling of the type decides it otherwise. */
export const reportConflictBody = (values: ReportConflictFormValues) => ({
  coi_type: values.coi_type,
  description: values.description.trim(),
  ...(values.severity ? { severity: values.severity } : {}),
});

/** A description of only spaces is none: the backend refuses it. */
const requiredText = (value?: string) => required(value?.trim());

interface ReportConflictDialogProps {
  resolve: {
    assignment: ProposalRoleAssignment;
    refetch(): void;
  };
}

/**
 * An evaluator reports a conflict of interest with the proposal they hold a
 * role on -- before confirming having none, or after, when it comes to
 * light later. The role stops giving access at once, until the call's
 * managers settle the conflict.
 */
export const ReportConflictDialog: FC<ReportConflictDialogProps> = ({
  resolve: { assignment, refetch },
}) => {
  const mutation = useManagedMutation<any, any, ReportConflictFormValues>({
    mutationFn: (values) =>
      proposalRoleAssignmentsReportConflict({
        path: { uuid: assignment.uuid },
        body: reportConflictBody(values),
      }),
    successMessage: translate(
      "The conflict of interest has been reported. The proposal is closed to you until the call's managers settle it.",
    ),
    errorMessage: translate('Unable to report the conflict of interest.'),
    refetch,
    invalidateQueries: [{ queryKey: ['my-evaluator-roles-count'] }],
  });

  return (
    <Form<ReportConflictFormValues>
      onSubmit={(values) => mutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Report a conflict of interest')}
            subtitle={translate(
              "With the proposal {proposal}. Your role on it gives no access from now on, until the call's managers settle the conflict.",
              { proposal: assignment.proposal_name },
            )}
            iconNode={<WarningOctagonIcon weight="bold" />}
            iconColor="danger"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Report conflict')}
                  variant="danger"
                />
              </>
            }
          >
            <SelectGroup
              name="coi_type"
              label={translate('Type of conflict')}
              required
              validate={required}
              options={COI_TYPE_OPTIONS}
              simpleValue
              placeholder={translate('Select the type of conflict')}
            />
            <TextGroup
              name="description"
              label={translate('Description')}
              description={translate(
                "What the conflict is, for the call's managers.",
              )}
              required
              validate={requiredText}
              rows={3}
            />
            <SelectGroup
              name="severity"
              label={translate('Severity')}
              description={translate(
                "Optional. If left empty, the call's handling of the type decides it.",
              )}
              options={getSeverityOptions()}
              simpleValue
              isClearable
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
