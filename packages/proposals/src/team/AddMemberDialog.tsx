import { UserCirclePlusIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Form } from 'react-final-form';
import { AsyncSelectGroup, required, SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import {
  filterRolesByType,
  RoleExpirationGroup,
  RoleSelectGroup,
  TeamRole,
  UserOption,
  usersAutocomplete,
} from 'waldur-projects';
import { useManagedMutation } from 'waldur-shell';
import { BaseButton, CloseDialogButton, ModalDialog } from 'waldur-ui';

import { GrantReasonGroup, grantReasonPayload } from './grantReason';
import { ManagerHandOverHint } from './ManagerHandOverHint';
import { ProposalExpiryHint } from './ProposalExpiryHint';
import { getRefusals } from './refusals';
import { addTeamUser, getTeamScopeType } from './teamApi';

export interface AddMemberDialogProps {
  /** The call, round or proposal whose team it is. */
  scope?: { uuid: string };
  /** The deployment's roles, to pick the offered ones from. */
  deploymentRoles: TeamRole[];
  roleTypes?: string[];
  /** Offers only the roles of these names; a single one is not asked for. */
  roles?: string[];
  /** Asks why the role is granted. */
  asksReason?: boolean;
  /** The scope's name, said in the subtitle. */
  scopeLabel?: string;
  /** Opens the invitation dialog; offered when no user matches the search. */
  onInviteByMail?(): void;
  refetch;
}

interface AddMemberFormData {
  role: TeamRole;
  expiration_time: string;
  user: any;
  reason?: string;
}

const getOptionLabel = (option) =>
  option.email
    ? (option.full_name || option.username) + ` (${option.email})`
    : option.full_name || option.username;

/** Gives a user a role in the team of a call, a round or a proposal. */
export const AddMemberDialog: FC<AddMemberDialogProps> = ({
  refetch,
  scope,
  roleTypes,
  roles,
  onInviteByMail,
  scopeLabel,
  deploymentRoles,
  asksReason,
}) => {
  const { showError, showErrorResponse } = useNotify();
  const saveUserMutation = useManagedMutation<any, any, AddMemberFormData>({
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
      ? { role: deploymentRoles.find((role) => role.name === roles[0]) }
      : {};

  return (
    <Form<AddMemberFormData>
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
              components={{ Option: UserOption }}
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
              <RoleSelectGroup
                options={filterRolesByType(
                  deploymentRoles,
                  roleTypes ?? [],
                ).filter((role) => !roles || roles.includes(role.name))}
              />
            )}
            {getTeamScopeType(roleTypes) === 'proposal' && (
              <ManagerHandOverHint
                proposal={scope}
                roleNames={[values.role?.name]}
                className="mb-5"
              />
            )}
            {asksReason && <GrantReasonGroup />}
            <RoleExpirationGroup />
            {getTeamScopeType(roleTypes) === 'proposal' && (
              <ProposalExpiryHint proposal={scope} />
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
