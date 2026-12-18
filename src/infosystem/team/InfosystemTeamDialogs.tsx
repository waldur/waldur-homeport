import { ClockIcon, UserCirclePlusIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  InfosystemEnvironment,
  infosystemEnvironmentsAddUser,
  infosystemEnvironmentsUpdateUser,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { usersAutocomplete } from '@/customer/team/utils';
import { AsyncSelectGroup, FormGroup, SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Role } from '@/permissions/types';
import { ExpirationTimeGroup } from '@/project/team/ExpirationTimeGroup';
import { UserListOptionInline } from '@/project/team/UserListOptionInline';

import { infosystemRoleSummary, useInfosystemRoles } from './roles';

interface AssignValues {
  user: { uuid: string };
  role: Role;
  expiration_time?: string;
}

const getUserLabel = (option) =>
  option.email
    ? `${option.full_name || option.username} (${option.email})`
    : option.full_name || option.username;

const formatRoleOption = (role: Role, { context }) =>
  context === 'value' ? (
    role.description || role.name
  ) : (
    <div>
      <div className="font-medium">{role.description || role.name}</div>
      {infosystemRoleSummary(role) && (
        <small className="text-tertiary whitespace-normal">
          {infosystemRoleSummary(role)}
        </small>
      )}
    </div>
  );

/** Gives an existing user a role on the infosystem. */
export const AssignInfosystemUserDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment; refetch(): void };
}> = ({ resolve: { infosystem, refetch } }) => {
  const { data: roles = [], isLoading } = useInfosystemRoles(
    infosystem.customer,
  );
  const assign = useManagedMutation<unknown, unknown, AssignValues>({
    mutationFn: (values) =>
      infosystemEnvironmentsAddUser({
        path: { uuid: infosystem.uuid },
        body: {
          user: values.user.uuid,
          role: values.role.uuid,
          expiration_time: values.expiration_time,
        } as any,
      }),
    successMessage: translate('Role has been granted.'),
    errorMessage: translate('Unable to grant role.'),
    refetch,
  });
  return (
    <Form<AssignValues>
      onSubmit={(values) =>
        assign.mutateAsync(values).catch(() => {
          // Reported by useManagedMutation.
        })
      }
    >
      {({ handleSubmit, submitting, invalid, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Add member')}
            subtitle={translate('Select a user and assign a role.')}
            iconNode={<UserCirclePlusIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  label={translate('Add role')}
                  submitting={submitting}
                  disabled={invalid || isLoading || roles.length === 0}
                  variant="primary"
                />
              </>
            }
          >
            <AsyncSelectGroup
              label={translate('User')}
              required
              name="user"
              placeholder={translate('Search and select user...')}
              loadOptions={usersAutocomplete}
              getOptionValue={(option) => option.uuid}
              getOptionLabel={getUserLabel}
              components={{ Option: UserListOptionInline }}
              validate={required}
            />
            {roles.length ? (
              <SelectGroup
                name="role"
                label={translate('Role')}
                required
                validate={required}
                options={roles}
                getOptionValue={(option) => option.uuid}
                getOptionLabel={(option) => option.description || option.name}
                formatOptionLabel={formatRoleOption}
                description={values.role && infosystemRoleSummary(values.role)}
              />
            ) : !isLoading ? (
              <FormGroup label={translate('Role')} required>
                <p className="text-quaternary mb-0">
                  {translate(
                    'No roles are available for this infosystem in your organization.',
                  )}
                </p>
              </FormGroup>
            ) : null}
            <ExpirationTimeGroup />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};

/** Changes when a member's role on the infosystem ends. */
export const UpdateInfosystemUserExpirationDialog: FC<{
  resolve: { row; infosystemUuid: string; refetch(): void };
}> = ({ resolve }) => {
  const update = useManagedMutation<
    unknown,
    unknown,
    { expiration_time: string }
  >({
    mutationFn: (values) =>
      infosystemEnvironmentsUpdateUser({
        path: { uuid: resolve.infosystemUuid },
        body: {
          user: resolve.row.user_uuid,
          role: resolve.row.role_name,
          expiration_time: values.expiration_time || null,
        } as any,
      }),
    successMessage: translate('Role expiration updated.'),
    errorMessage: translate('Unable to update role.'),
    refetch: resolve.refetch,
  });
  return (
    <Form
      onSubmit={(values: { expiration_time: string }) =>
        update.mutateAsync(values).catch(() => {
          // Reported by useManagedMutation.
        })
      }
      initialValues={{ expiration_time: resolve.row.expiration_time }}
    >
      {({ handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Update role expiration')}
            iconNode={<ClockIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  label={translate('Save')}
                  submitting={submitting}
                  variant="primary"
                />
              </>
            }
          >
            <ExpirationTimeGroup disabled={submitting} />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
