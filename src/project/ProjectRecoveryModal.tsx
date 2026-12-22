import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { DateTime } from 'luxon';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Project,
  ProjectRecoveryRequest,
  projectsRecover,
} from 'waldur-js-client';

import {
  AlertItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { required } from '@/core/validators';
import { RadioGroup, DateGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useNotify } from '@/store/notify';
import { RoleField } from '@/user/affiliations/RoleField';
import { useUser } from '@/workspace/hooks';

import { getEndDateStatus } from './endDateStatus';

interface ProjectRecoveryModalProps {
  resolve: { project: Project };
}

export const ProjectRecoveryModal: FC<ProjectRecoveryModalProps> = ({
  resolve: { project },
}) => {
  const { showSuccess, showErrorResponse } = useNotify();
  const { closeDialog } = useModal();
  const user = useUser();

  const handleRecover = async (values: any) => {
    try {
      const body: ProjectRecoveryRequest = {};

      if (values.roleRecoveryOption === 'restore_team_members') {
        body.restore_team_members = true;
      } else if (
        values.roleRecoveryOption === 'send_invitations_to_previous_members'
      ) {
        body.send_invitations_to_previous_members = true;
      }

      if (values.end_date) {
        body.end_date = values.end_date;
      }

      const response = await projectsRecover({
        path: { uuid: project.uuid },
        body,
      });

      showSuccess(translate('Project has been successfully recovered.'));

      // Show recovery info if available
      const recoveredProject = response.data as any;
      if (recoveredProject.recovery_info) {
        const info = recoveredProject.recovery_info;
        if (info.restored_users_count) {
          showSuccess(
            translate('Restored {count} team members.', {
              count: info.restored_users_count,
            }),
          );
        }
        if (info.sent_invitations_count) {
          showSuccess(
            translate('Sent {count} invitations to previous team members.', {
              count: info.sent_invitations_count,
            }),
          );
        }
      }

      closeDialog();
      window.location.reload();
    } catch (error) {
      showErrorResponse(error, translate('Unable to recover project.'));
    }
  };

  // The backend refuses a recovery that leaves the project expired: the daily
  // end date task would remove it again.
  const isExpired = getEndDateStatus(project, 0)?.kind === 'expired';
  // Ending today leaves the project open only when it has a grace period.
  const hasGracePeriod =
    (project.grace_period_days ?? project.customer_grace_period_days ?? 0) > 0;
  const hasTerminationMetadata = !!project.termination_metadata;
  const previousMembers =
    (project.termination_metadata as any)?.user_roles || [];
  const hasPreviousMembers = previousMembers.length > 0;

  const roleRecoveryChoices = useMemo(
    () => [
      {
        value: '',
        label: translate('Do not restore team members'),
        description: translate(
          'Project will be recovered without restoring any team members',
        ),
      },
      {
        value: 'send_invitations_to_previous_members',
        label: translate('Re-invite team members ({count} users)', {
          count: previousMembers.length,
        }),
        description: translate('Send invitations to users with prior access'),
      },
      ...(user.is_staff
        ? [
            {
              value: 'restore_team_members',
              label: translate('Restore team members ({count} users)', {
                count: previousMembers.length,
              }),
              description: translate(
                'Automatically restore team members who had access before project deletion (staff only)',
              ),
            },
          ]
        : []),
    ],
    [user, previousMembers],
  );

  return (
    <Form
      onSubmit={handleRecover}
      render={({ handleSubmit, submitting, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Recover Project')}
            subtitle={
              <ScopeSubtitle
                label={translate('Project name')}
                name={project.name}
              />
            }
            iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  label={translate('Recover Project')}
                  variant="primary"
                />
              </>
            }
          >
            <div className="mb-3">
              <h5>{translate('Project Recovery')}</h5>
              <p className="text-quaternary mb-2.5">
                {translate(
                  'You are about to recover the removed project "{projectName}". This action will:',
                  { projectName: project.name },
                )}
              </p>
              <ul className="list-unstyled">
                <li className="mb-1.5">
                  <CheckIcon className="text-success me-1.5" weight="bold" />
                  {translate('Restore project access and functionality')}
                </li>
                <li className="mb-1.5">
                  <CheckIcon className="text-success me-1.5" weight="bold" />
                  {translate('Re-enable project management capabilities')}
                </li>
                <li className="mb-1.5">
                  <WarningIcon className="text-warning me-1.5" weight="bold" />
                  {translate('Resources will need to be manually recreated')}
                </li>
                {!hasTerminationMetadata && (
                  <li className="mb-1.5">
                    <WarningIcon
                      className="text-warning me-1.5"
                      weight="bold"
                    />
                    {translate(
                      'User roles will need to be manually reassigned',
                    )}
                  </li>
                )}
              </ul>
            </div>

            {hasPreviousMembers && (
              <div className="mb-3">
                <RadioGroup
                  name="roleRecoveryOption"
                  defaultValue=""
                  label={translate(
                    'Choose what should be restored along with the project:',
                  )}
                  choices={roleRecoveryChoices}
                />

                {(values.roleRecoveryOption ===
                  'send_invitations_to_previous_members' ||
                  values.roleRecoveryOption === 'restore_team_members') && (
                  <div className="border border-secondary rounded-lg p-2.5 mb-2.5 mt-2.5 overflow-y-auto max-h-50">
                    <h6 className="mb-1.5">
                      {translate('Previous team members:')}
                    </h6>
                    <Table density="compact" className="mb-0">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{translate('Name')}</TableHead>
                          <TableHead>{translate('Email')}</TableHead>
                          <TableHead>{translate('Role')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {previousMembers.map((member, index) => (
                          <TableRow key={index}>
                            <TableCell>
                              {member.user_first_name || member.user_last_name
                                ? `${member.user_first_name} ${member.user_last_name}`.trim()
                                : member.user_username}
                            </TableCell>
                            <TableCell>{member.user_email}</TableCell>
                            <TableCell>
                              <RoleField row={member} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}

            <div className="mb-3">
              <DateGroup
                name="end_date"
                placeholder="YYYY-MM-DD"
                label={
                  isExpired
                    ? translate('End date')
                    : translate('End date (optional)')
                }
                description={
                  isExpired
                    ? translate(
                        "The project's end date has passed. Without a later one, the project would be removed again.",
                      )
                    : translate(
                        'Set an expiration date for the recovered project',
                      )
                }
                required={isExpired}
                validate={isExpired ? required : undefined}
                minDate={DateTime.now()
                  .plus({ days: hasGracePeriod ? 0 : 1 })
                  .toISODate()}
              />
            </div>

            {!hasTerminationMetadata && (
              <AlertItem
                type="floating"
                variant="info"
                title={translate('Basic Recovery Available')}
                body={translate(
                  'This project was deleted before team member metadata was captured. Only basic project recovery is available. Team members will need to be manually added after recovery.',
                )}
              />
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};
