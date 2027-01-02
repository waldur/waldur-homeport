import { PencilSimpleIcon } from '@phosphor-icons/react';
import {
  OpenStackDnsRecordSet,
  openstackDnsRecordsetsDestroy,
  openstackDnsRecordsetsPull,
  openstackDnsRecordsetsSetErred,
  openstackDnsRecordsetsSetOk,
} from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { validateState } from '@/resource/actions/base';
import { DestroyActionItem } from '@/resource/actions/DestroyActionItem';
import { DialogActionItem } from '@/resource/actions/DialogActionItem';
import { PullActionItem } from '@/resource/actions/PullActionItem';
import { createSetErredAction } from '@/resource/actions/SetResourceErredAction';
import { createSetOkAction } from '@/resource/actions/SetResourceOkAction';
import { ActionConfiguration, ActionItemType } from '@/resource/actions/types';

import { validateRecordSetEditable } from './utils';

const EditRecordSetDialog = lazyComponent(() =>
  import('./EditRecordSetDialog').then((module) => ({
    default: module.EditRecordSetDialog,
  })),
);

const PullRecordSetAction: ActionItemType<OpenStackDnsRecordSet> = ({
  resource,
  refetch,
}) => (
  <PullActionItem
    apiMethod={(uuid: string) => openstackDnsRecordsetsPull({ path: { uuid } })}
    resource={resource}
    refetch={refetch}
  />
);

const EditRecordSetAction: ActionItemType<OpenStackDnsRecordSet> = ({
  resource,
  refetch,
}) => (
  <DialogActionItem
    validators={[validateState('OK'), validateRecordSetEditable]}
    title={translate('Edit')}
    modalComponent={EditRecordSetDialog}
    resource={resource}
    extraResolve={{ refetch }}
    iconNode={<PencilSimpleIcon weight="bold" />}
  />
);

const DestroyRecordSetAction: ActionItemType<OpenStackDnsRecordSet> = ({
  resource,
  refetch,
}) => (
  <DestroyActionItem
    apiMethod={(id) => openstackDnsRecordsetsDestroy({ path: { uuid: id } })}
    validators={[validateState('OK', 'ERRED'), validateRecordSetEditable]}
    resource={resource}
    refetch={refetch}
  />
);

export const OpenStackDnsRecordSetActions: ActionConfiguration = {
  type: 'OpenStack.DnsRecordSet',
  actions: [
    PullRecordSetAction,
    EditRecordSetAction,
    DestroyRecordSetAction,
    createSetErredAction(openstackDnsRecordsetsSetErred),
    createSetOkAction(openstackDnsRecordsetsSetOk),
  ],
};
