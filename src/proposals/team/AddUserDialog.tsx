import { UserCirclePlusIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Form } from 'react-final-form';
import { RoleDetails } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { ENV } from '@/core/config';
import { required } from '@/core/validators';
import { usersAutocomplete } from '@/customer/team/utils';
import { AsyncSelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import {
  GrantReasonGroup,
  grantReasonPayload,
} from '@/permissions/grantReason';
import { ExpirationTimeGroup } from '@/project/team/ExpirationTimeGroup';
import { RoleGroup } from '@/project/team/RoleGroup';
import { UserListOptionInline } from '@/project/team/UserListOptionInline';
import { useNotify } from '@/store/notify';

import { ManagerHandOverHint } from './ManagerHandOverHint';
import { ProposalExpiryHint } from './ProposalExpiryHint';
import { getRefusals } from './refusals';
import { addTeamUser, getTeamScopeType } from './teamApi';
import { AddUserDialogProps } from './types';

interface AddUserDialogFormData {
  role: RoleDetails;
  expiration_time: string;
  user: any;
  reason?: string;
}

const getOptionLabel = (option) =>
  option.email
    ? (option.full_name || option.username) + ` (${option.email})`
    : option.full_name || option.username;

export const AddUserDialog: FC<AddUserDialogProps> = ({
  refetch,
  scope,
  roleTypes,
  roles,
  onInviteByMail,
  scopeLabel,
}) => {
  const { showError, showErrorResponse } = useNotify();
  const saveUserMutation = useManagedMutation<any, any, AddUserDialogFormData>({
    mutationFn: (formData) =>
      addTeamUser(getTeamScopeType(roleTypes), scope.uuid, {
        user: formData.user.uuid,
        expiration_time: formData.expiration_time,
        role: roles && roles.length === 1 ? roles[0] : formData.role.name,
        // Kept with the grant and shown in the team list, e.g. the signed
        // contract a reviewer's access rests on.
        ...grantReasonPayload(formData.reason),
      }),
    successMessage: translate('User has been added.'),
    // A refused grant says why in the backend's words (no contract for the
    // round, not in good standing); anything else as usual.
    onError: (error) => {
      const refusals = getRefusals(error);
      if (refusals.length) {
        showError(`${translate('Unable to add user.')} ${refusals.join(' ')}`);
      } else {
        showErrorResponse(error, translate('Unable to add user.'));
      }
    },
    refetch,
  });

  const initialValues =
    roles && roles.length === 1
      ? { role: ENV.roles.find((role) => role.name === roles[0]) }
      : {};

  return (
    <Form<AddUserDialogFormData>
      // The mutation reports a failure itself; the form only waits for it.
      onSubmit={(values) =>
        saveUserMutation.mutateAsync(values).catch(() => undefined)
      }
      initialValues={initialValues}
    >
      {({ handleSubmit, submitting, invalid, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Add member')}
            subtitle={
              scopeLabel
                ? translate('Select a user and assign a role in {scope}.', {
                    scope: scopeLabel,
                  })
                : translate('Select a user and assign a role.')
            }
            iconNode={<UserCirclePlusIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  label={translate('Add role')}
                  submitting={submitting}
                  disabled={invalid}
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
              getOptionLabel={getOptionLabel}
              components={{ Option: UserListOptionInline }}
              noOptionsMessage={() =>
                onInviteByMail ? (
                  <>
                    {translate('Not found?')}{' '}
                    <BaseButton
                      variant="text-primary"
                      size="sm"
                      label={translate('Invite them by email')}
                      onClick={onInviteByMail}
                    />
                  </>
                ) : (
                  translate('No users found.')
                )
              }
              validate={required}
            />

            {roles && roles.length === 1 ? null : (
              <RoleGroup types={roleTypes} roleNames={roles} />
            )}
            {getTeamScopeType(roleTypes) === 'proposal' && (
              <ManagerHandOverHint
                proposal={scope}
                roleNames={[values.role?.name]}
                className="mb-5"
              />
            )}
            <GrantReasonGroup />
            <ExpirationTimeGroup />
            {getTeamScopeType(roleTypes) === 'proposal' && (
              <ProposalExpiryHint proposal={scope} />
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
