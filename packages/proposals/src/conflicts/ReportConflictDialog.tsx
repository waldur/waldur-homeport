import { WarningOctagonIcon } from '@phosphor-icons/react';
import { InvalidateQueryFilters } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import { required, SelectGroup, SubmitButton, TextGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  CoiSeverityLevel,
  CoiTypeEnum,
  ProposalRoleAssignment,
  proposalRoleAssignmentsReportConflict,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { CloseDialogButton, ModalDialog } from 'waldur-ui';

import { getCoiTypeOptions } from './coiTypes';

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
    refetch?(): void;
    /** The app's own queries that list the role, to read again. */
    invalidateQueries?: InvalidateQueryFilters[];
  };
}

/**
 * An evaluator reports a conflict of interest with the proposal they hold a
 * role on -- before confirming having none, or after, when it comes to
 * light later. The role stops giving access at once, until the call's
 * managers settle the conflict.
 */
export const ReportConflictDialog: FC<ReportConflictDialogProps> = ({
  resolve: { assignment, refetch, invalidateQueries },
}) => {
  const typeOptions = useMemo(getCoiTypeOptions, []);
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
    invalidateQueries,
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
              options={typeOptions}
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
