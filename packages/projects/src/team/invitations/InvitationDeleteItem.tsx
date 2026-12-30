import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { userInvitationsDelete } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { RemovalMenuItem } from 'waldur-ui';

import { InvitationItemProps } from './types';

/** Deletes an invitation, whatever its state; the backend lets only staff. */
export const InvitationDeleteItem: FC<
  Pick<InvitationItemProps, 'invitation' | 'refetch'>
> = ({ invitation, refetch }) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      userInvitationsDelete({ path: { uuid: invitation.uuid } }),
    refetch,
    successMessage: translate('Invitation has been deleted.'),
    errorMessage: translate('Unable to delete invitation.'),
  });

  return (
    <RemovalMenuItem
      action={mutate}
      label={translate('Delete')}
      disabled={isPending}
    />
  );
};
