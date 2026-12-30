import { FC } from 'react';

import { AddMemberDialog } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { isGrantReasonEnabled } from '@/permissions/grantReason';

import { AddUserDialogProps } from './types';

/** The shared dialog, with the portal's roles and settings. */
export const AddUserDialog: FC<AddUserDialogProps> = (props) => (
  <AddMemberDialog
    {...props}
    deploymentRoles={ENV.roles}
    asksReason={isGrantReasonEnabled()}
  />
);
