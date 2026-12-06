import { PencilSimpleIcon } from '@phosphor-icons/react';
import { FC, useCallback, useEffect, useMemo } from 'react';
import { Form, FormRenderProps } from 'react-final-form';
import {
  GroupInvitation,
  Project,
  RoleDetails,
  userGroupInvitationsPartialUpdate,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { required, validateMaxLength } from '@/core/validators';
import { useCustomerProjects } from '@/customer/workspace/fetchCustomer';
import { SubmitButton, TextGroup, RadioGroup } from '@/form';
import { translate } from '@/i18n';
import { invitationTypeOptions } from '@/invitations/actions/constants';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { Role } from '@/permissions/types';
import { useNotify } from '@/store/notify';
import { useCustomer, useUser } from '@/workspace/hooks';
import { Customer } from '@/workspace/types';

import { AdvancedSettingsGroup } from './AdvancedSettingsGroup';
import { AutoCreateProjectGroup } from './AutoCreateProjectGroup';
import { ProjectGroup } from './ProjectGroup';
import { RestrictionsInfoCard } from './RestrictionsInfoCard';
import { RoleGroup } from './RoleGroup';
import { GroupInvitationType } from './types';

interface OwnProps {
  resolve: {
    refetch(): void;
    roles: Role[];
    invitation: GroupInvitation;
  };
}

interface GroupInvitationEditFormData {
  type: GroupInvitationType;
  role: RoleDetails;
  project: Project;
  auto_create_project: boolean;
  auto_approve: boolean;
  allow_custom_project_details: boolean;
  allow_multiple_requests: boolean;
  project_name_template: string;
  user_affiliations: Array<string>;
  user_email_patterns: Array<string>;
  custom_text: string;
}

type GroupInvitationEditFormBodyProps =
  FormRenderProps<GroupInvitationEditFormData> & {
    roles: Role[];
    typeOptions: typeof invitationTypeOptions;
    customer: Customer;
    loading: boolean;
  };

const GroupInvitationEditFormBody: FC<GroupInvitationEditFormBodyProps> = ({
  handleSubmit,
  submitting,
  values,
  form,
  invalid,
  roles,
  typeOptions,
  customer,
  loading,
}) => {
  const filteredRoles = useMemo(
    () =>
      values?.type === 'public'
        ? roles.filter((role) => role.content_type === 'project')
        : roles,
    [values?.type, roles],
  );

  useEffect(() => {
    if (values.type === 'public') {
      form.change('auto_create_project', true);
      if (values.role?.content_type !== 'project') {
        form.change('role', null);
      }
    }
  }, [values.type, form.change]);

  useEffect(() => {
    if (values.auto_create_project) {
      form.change('project', null);
    }
  }, [values.auto_create_project, form.change]);

  return (
    <form onSubmit={handleSubmit}>
      <ModalDialog
        title={translate('Edit group invitation')}
        iconNode={<PencilSimpleIcon weight="bold" />}
        iconColor="info"
        footer={
          <>
            <CloseDialogButton />
            <SubmitButton
              submitting={submitting}
              invalid={invalid}
              label={translate('Save changes')}
            />
          </>
        }
      >
        <RadioGroup
          name="type"
          label={translate('Invitation type')}
          required
          validate={required}
          choices={typeOptions}
          disabled={submitting}
        />
        <RoleGroup roles={filteredRoles} disabled={submitting} />
        <ProjectGroup
          key={String(values.auto_create_project)}
          customer={customer}
          loading={loading}
          disabled={submitting || values?.auto_create_project}
          required={!values?.auto_create_project}
        />
        <AutoCreateProjectGroup disabled={submitting} />
        <RestrictionsInfoCard customer={customer} project={values?.project} />
        <TextGroup
          name="custom_text"
          validate={validateMaxLength(500)}
          label={translate('Custom text')}
          description={translate(
            'Optional message displayed to users viewing this invitation.',
          )}
          disabled={submitting}
        />
        <AdvancedSettingsGroup disabled={submitting} />
      </ModalDialog>
    </form>
  );
};

export const GroupInvitationEditDialog = ({
  resolve: { refetch, roles, invitation },
}: OwnProps) => {
  const { showSuccess, showErrorResponse } = useNotify();
  const customer = useCustomer();
  const user = useUser();
  const isStaffUser = user?.is_staff;
  const { loading } = useCustomerProjects();

  const typeOptions = useMemo(
    () =>
      isStaffUser
        ? invitationTypeOptions
        : invitationTypeOptions.filter((option) => option.value !== 'public'),
    [isStaffUser],
  );

  // Find the matching Role object from ENV.roles for the invitation's role UUID
  const initialRole = useMemo(
    () => ENV.roles.find((r) => r.uuid === invitation.role),
    [invitation.role],
  );

  const initialProject = useMemo(() => {
    if (
      initialRole?.content_type === 'project' &&
      !invitation.auto_create_project
    ) {
      return customer?.projects?.find((p) => p.uuid === invitation.scope_uuid);
    }
    return undefined;
  }, [initialRole, invitation, customer]);

  const initialValues = useMemo(
    () => ({
      type: (invitation.is_public
        ? 'public'
        : 'private') as GroupInvitationType,
      role: initialRole,
      project: initialProject,
      auto_create_project: invitation.auto_create_project ?? false,
      auto_approve: invitation.auto_approve ?? false,
      allow_custom_project_details:
        invitation.allow_custom_project_details ?? false,
      allow_multiple_requests: invitation.allow_multiple_requests ?? false,
      project_name_template: invitation.project_name_template ?? '',
      user_affiliations: invitation.user_affiliations ?? [],
      user_email_patterns: invitation.user_email_patterns ?? [],
      custom_text: invitation.custom_text ?? '',
    }),
    [invitation, initialRole, initialProject],
  );

  const updateInvitation = useCallback(
    async (formData) => {
      try {
        let scope = customer.url;
        if (
          formData.role.content_type === 'project' &&
          !formData.auto_create_project
        ) {
          scope = formData.project?.url ?? customer.url;
        }
        await userGroupInvitationsPartialUpdate({
          path: { uuid: invitation.uuid },
          body: {
            is_public: formData.type === 'public',
            role: formData.role.uuid,
            scope,
            custom_text: formData.custom_text || '',
            ...(formData.role.content_type === 'project'
              ? {
                  project_role: formData.role.uuid,
                  project_name_template: formData.project_name_template,
                  auto_create_project: formData.auto_create_project,
                  auto_approve: formData.auto_approve,
                  allow_custom_project_details:
                    formData.allow_custom_project_details,
                  allow_multiple_requests: formData.allow_multiple_requests,
                  user_affiliations: formData.user_affiliations,
                  user_email_patterns: formData.user_email_patterns,
                }
              : {
                  auto_create_project: false,
                  auto_approve: false,
                  allow_custom_project_details: false,
                  allow_multiple_requests: false,
                }),
          },
        });
        showSuccess(translate('Group invitation has been updated.'));
        if (refetch) refetch();
      } catch (e) {
        showErrorResponse(e, translate('Unable to update group invitation.'));
      }
    },
    [customer, invitation.uuid, refetch, showSuccess, showErrorResponse],
  );

  return (
    <Form<GroupInvitationEditFormData>
      onSubmit={updateInvitation}
      initialValues={initialValues}
      render={(formProps) => (
        <GroupInvitationEditFormBody
          {...formProps}
          roles={roles}
          typeOptions={typeOptions}
          customer={customer}
          loading={loading}
        />
      )}
    />
  );
};
