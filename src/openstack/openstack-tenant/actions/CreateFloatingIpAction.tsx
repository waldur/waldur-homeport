import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { OpenStackTenant } from '@/openstack/openstack-tenant/types';
import { validateState } from '@/resource/actions/base';
import { DialogActionButton } from '@/resource/actions/DialogActionButton';
import { ActionContext } from '@/resource/actions/types';

import { TenantActionProps } from './types';

const CreateFloatingIpDialog = lazyComponent(() =>
  import('./CreateFloatingIpDialog').then((module) => ({
    default: module.CreateFloatingIpDialog,
  })),
);

function checkExternalNetwork(ctx: ActionContext<OpenStackTenant>): string {
  if (!ctx.resource.external_network_id) {
    return translate(
      'Cannot create floating IP if tenant external network is not defined.',
    );
  }
}

const validators = [validateState('OK'), checkExternalNetwork];

export const CreateFloatingIpAction: FC<TenantActionProps> = ({
  resource,
  refetch,
}) => (
  <DialogActionButton
    title={translate('Create')}
    iconNode={<PlusCircleIcon weight="bold" />}
    modalComponent={CreateFloatingIpDialog}
    resource={resource}
    validators={validators}
    extraResolve={{ refetch }}
  />
);
