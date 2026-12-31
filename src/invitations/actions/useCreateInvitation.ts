import { useMemo } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { useCustomerProjects } from '@/customer/workspace/fetchCustomer';
import { useModal } from '@/modal/actions';
import { PermissionMap } from '@/permissions/enums';
import { checkScope } from '@/permissions/hasPermission';
import { useUser, useCustomer, useProject } from '@/workspace/hooks';

import { getInvitationDialogSize } from './create/getInvitationDialogSize';
import { InvitationContext } from './types';

const InvitationCreateDialog = lazyComponent(() =>
  import('./create/InvitationCreateDialog').then((module) => ({
    default: module.InvitationCreateDialog,
  })),
);

/** Opens the invite dialog for the portal's user and organization. */
export const useOpenInvitationDialog = () => {
  const user = useUser();
  const customer = useCustomer();
  const { openDialog } = useModal();
  return (context: Omit<InvitationContext, 'customer' | 'user'>) =>
    openDialog(InvitationCreateDialog, {
      size: getInvitationDialogSize(),
      resolve: { ...context, user, customer },
    });
};

export const useCreateInvitation = (
  context: Omit<InvitationContext, 'customer' | 'user'>,
) => {
  const user = useUser();
  const customer = useCustomer();
  const { loading: loadingProjects } = useCustomerProjects();
  const project = useProject();
  const openInvitationDialog = useOpenInvitationDialog();
  const callback = () => openInvitationDialog(context);

  const canInvite = useMemo(
    () =>
      !!context.roleTypes?.some((roleType) => {
        let scope: any = context.scope;
        if (roleType === 'call_organizer') {
          scope = context.scope.manager_uuid;
        }
        if (!scope) {
          switch (roleType) {
            case 'customer':
              scope = customer;
              break;
            case 'project':
              scope = context.project || project;
              break;
            default:
              return false;
          }
        }
        const permission = PermissionMap[roleType];
        return (
          (customer &&
            checkScope(user, 'customer', customer.uuid, permission)) ||
          (scope && checkScope(user, roleType, scope.uuid, permission)) ||
          (scope &&
            typeof scope === 'string' &&
            checkScope(user, roleType, scope, permission))
        );
      }),
    [context, user, customer, project],
  );

  return { callback, canInvite, loadingProjects };
};
