import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { TenantActionProps } from '@/openstack/openstack-tenant/actions/types';
import { validateState } from '@/resource/actions/base';
import { DialogActionButton } from '@/resource/actions/DialogActionButton';

const CreateDnsZoneDialog = lazyComponent(() =>
  import('./CreateDnsZoneDialog').then((module) => ({
    default: module.CreateDnsZoneDialog,
  })),
);

const validators = [validateState('OK')];

export const CreateDnsZoneAction: FC<TenantActionProps> = ({
  resource,
  refetch,
}) => (
  <DialogActionButton
    title={translate('Create')}
    iconNode={<PlusCircleIcon weight="bold" />}
    modalComponent={CreateDnsZoneDialog}
    resource={resource}
    validators={validators}
    extraResolve={{ refetch }}
  />
);
