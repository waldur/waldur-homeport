import {
  PencilSimpleIcon,
  ShareNetworkIcon,
  LinkBreakIcon,
} from '@phosphor-icons/react';
import {
  OpenStackDnsZone,
  openstackDnsZonesDestroy,
  openstackDnsZonesPull,
  openstackDnsZonesSetErred,
  openstackDnsZonesSetOk,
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

import {
  getZoneDeletionNote,
  validateZoneHasShares,
  validateZoneOwned,
} from './utils';

const EditDnsZoneDialog = lazyComponent(() =>
  import('./EditDnsZoneDialog').then((module) => ({
    default: module.EditDnsZoneDialog,
  })),
);
const ShareDnsZoneDialog = lazyComponent(() =>
  import('./ShareDnsZoneDialog').then((module) => ({
    default: module.ShareDnsZoneDialog,
  })),
);
const UnshareDnsZoneDialog = lazyComponent(() =>
  import('./UnshareDnsZoneDialog').then((module) => ({
    default: module.UnshareDnsZoneDialog,
  })),
);

const ownedAndOk = [validateState('OK'), validateZoneOwned];

const PullDnsZoneAction: ActionItemType<OpenStackDnsZone> = ({
  resource,
  refetch,
}) => (
  <PullActionItem
    apiMethod={(uuid: string) => openstackDnsZonesPull({ path: { uuid } })}
    resource={resource}
    refetch={refetch}
  />
);

const EditDnsZoneAction: ActionItemType<OpenStackDnsZone> = ({
  resource,
  refetch,
}) => (
  <DialogActionItem
    validators={ownedAndOk}
    title={translate('Edit')}
    modalComponent={EditDnsZoneDialog}
    resource={resource}
    extraResolve={{ refetch }}
    iconNode={<PencilSimpleIcon weight="bold" />}
  />
);

const ShareDnsZoneAction: ActionItemType<OpenStackDnsZone> = ({
  resource,
  refetch,
}) => (
  <DialogActionItem
    validators={ownedAndOk}
    title={translate('Share')}
    modalComponent={ShareDnsZoneDialog}
    resource={resource}
    extraResolve={{ refetch }}
    iconNode={<ShareNetworkIcon weight="bold" />}
    dialogSize="sm"
  />
);

const UnshareDnsZoneAction: ActionItemType<OpenStackDnsZone> = ({
  resource,
  refetch,
}) => (
  <DialogActionItem
    validators={[...ownedAndOk, validateZoneHasShares]}
    title={translate('Unshare')}
    modalComponent={UnshareDnsZoneDialog}
    resource={resource}
    extraResolve={{ refetch }}
    iconNode={<LinkBreakIcon weight="bold" />}
    dialogSize="sm"
  />
);

const DestroyDnsZoneAction: ActionItemType<OpenStackDnsZone> = ({
  resource,
  refetch,
}) => (
  <DestroyActionItem
    apiMethod={(id) => openstackDnsZonesDestroy({ path: { uuid: id } })}
    validators={[validateState('OK', 'ERRED'), validateZoneOwned]}
    resource={resource}
    refetch={refetch}
    dialogSubtitle={getZoneDeletionNote(resource)}
  />
);

export const OpenStackDnsZoneActions: ActionConfiguration = {
  type: 'OpenStack.DnsZone',
  actions: [
    PullDnsZoneAction,
    EditDnsZoneAction,
    ShareDnsZoneAction,
    UnshareDnsZoneAction,
    DestroyDnsZoneAction,
    createSetErredAction(openstackDnsZonesSetErred),
    createSetOkAction(openstackDnsZonesSetOk),
  ],
};
