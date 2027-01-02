import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { openstackTenantsPullDnsZones } from 'waldur-js-client';

import { translate } from '@/i18n';
import { TenantActionProps } from '@/openstack/openstack-tenant/actions/types';
import { AsyncActionButton } from '@/resource/actions/AsyncActionButton';
import { validateState } from '@/resource/actions/base';

const validators = [validateState('OK')];

export const PullDnsZonesAction: FC<TenantActionProps> = ({
  resource,
  refetch,
}) => (
  <AsyncActionButton
    title={translate('Synchronize')}
    iconNode={<ArrowsClockwiseIcon weight="bold" />}
    resource={resource}
    validators={validators}
    apiMethod={(uuid) => openstackTenantsPullDnsZones({ path: { uuid } })}
    refetch={refetch}
  />
);
