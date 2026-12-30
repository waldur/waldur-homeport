import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { UserRoleDetails } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { RemovalMenuItem } from 'waldur-ui';

import { deleteTeamUser, TeamScopeType } from './teamApi';

interface RemoveMemberItemProps {
  permission: Pick<
    UserRoleDetails,
    'user_uuid' | 'user_full_name' | 'user_username' | 'role_name'
  >;
  scope: { uuid?: string };
  scopeType: TeamScopeType;
  refetch(): void;
  /** Shown as the tooltip of a disabled Remove, e.g. the last manager. */
  disabledReason?: string;
  /** Said in the confirmation below the question, e.g. that the change is
   * made for the applicant. */
  confirmationNote?: ReactNode;
}

/** Removes a member of the team, after asking, in their row's menu. */
export const RemoveMemberItem: FC<RemoveMemberItemProps> = ({
  permission,
  scope,
  scopeType,
  refetch,
  disabledReason,
  confirmationNote,
}) => {
  const deleteMutation = useManagedMutation<any, any, void>({
    mutationFn: () =>
      deleteTeamUser(scopeType, scope.uuid, {
        user: permission.user_uuid,
        role: permission.role_name,
      }),
    successMessage: translate('Team member has been removed.'),
    errorMessage: translate('Unable to delete team member.'),
    refetch,
    confirmation: {
      title: translate('Confirmation'),
      body: (
        <>
          {translate('Are you sure you want to remove {userName}?', {
            userName: permission.user_full_name || permission.user_username,
          })}
          {confirmationNote ? (
            <p className="mt-1.5 mb-0">{confirmationNote}</p>
          ) : null}
        </>
      ),
    },
  });
  return (
    <RemovalMenuItem
      action={() => deleteMutation.mutate()}
      disabled={deleteMutation.isPending || Boolean(disabledReason)}
      tooltip={disabledReason}
      label={translate('Remove')}
    />
  );
};
