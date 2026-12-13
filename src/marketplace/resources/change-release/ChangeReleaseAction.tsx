import { GitBranchIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  marketplaceResourcesOfferingRetrieve,
  marketplaceResourcesReleaseTargetsRetrieve,
} from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import {
  getReleaseLabel,
  getReleaseOptionLabel,
} from '@/marketplace/releases/utils';
import { PermissionEnum } from '@/permissions/enums';
import { hasAllPermissions } from '@/permissions/hasPermission';
import { validateState } from '@/resource/actions/base';
import { DialogActionItem } from '@/resource/actions/DialogActionItem';
import { ActionItemType } from '@/resource/actions/types';
import { useUser } from '@/workspace/hooks';

import { getMarketplaceResourceUuid } from '../actions/utils';

import { getReleaseTargetsQueryKey } from './queryKeys';

const ChangeReleaseDialog = lazyComponent(() =>
  import('./ChangeReleaseDialog').then((module) => ({
    default: module.ChangeReleaseDialog,
  })),
);

/**
 * The offering's release settings: the marketplace resource carries them;
 * a scope resource (a VM, a tenant) reads them from its offering.
 */
const useReleaseSettings = (resource) => {
  const resourceUuid = getMarketplaceResourceUuid(resource);
  const own = resource.offering_release_settings;
  const { data: offering } = useQuery({
    queryKey: ['resource-offering', resourceUuid],
    queryFn: () =>
      marketplaceResourcesOfferingRetrieve({
        path: { uuid: resourceUuid },
      }).then((response) => response.data),
    enabled: Boolean(resourceUuid) && !own,
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
  });
  if (own) {
    return {
      enabled: Boolean(own.enabled),
      label: getReleaseLabel(own.label),
      upgradePolicy: own.upgrade_policy || 'any',
    };
  }
  const pluginOptions = offering?.plugin_options;
  return {
    enabled: Boolean(pluginOptions?.releases_enabled),
    label: getReleaseLabel(getReleaseOptionLabel(offering?.options)),
    upgradePolicy: pluginOptions?.release_upgrade_policy || 'any',
  };
};

/**
 * Shown for a resource of an offering that publishes releases. It is disabled,
 * with the reason as its tooltip, while the resource cannot move to another
 * release: the server says why (the offering's rules, its integration, the
 * resource's state or an unfinished change).
 */
export const ChangeReleaseAction: ActionItemType = ({ resource, refetch }) => {
  const user = useUser();
  const settings = useReleaseSettings(resource);
  const resourceUuid = getMarketplaceResourceUuid(resource);
  // Moving a resource to another release submits a marketplace order.
  const canOrder =
    Boolean(resourceUuid) &&
    hasAllPermissions(
      user,
      [PermissionEnum.UPDATE_RESOURCE_OPTIONS, PermissionEnum.CREATE_ORDER],
      {
        projectId: resource.project_uuid,
        customerId: resource.customer_uuid,
      },
    );
  const visible = canOrder && settings.enabled;
  const { data: targets, isLoading } = useQuery({
    queryKey: getReleaseTargetsQueryKey(resourceUuid),
    queryFn: () =>
      marketplaceResourcesReleaseTargetsRetrieve({
        path: { uuid: resourceUuid },
      }).then((response) => response.data),
    enabled: visible,
  });
  const validators = useMemo(
    () => [
      (context) => {
        if (isLoading) {
          return translate('Checking whether the {label} can be changed…', {
            label: settings.label,
          });
        }
        // Without the server's answer, at least the state is known.
        return targets
          ? targets.change_refusal || undefined
          : validateState('OK')(context);
      },
    ],
    [isLoading, targets, settings.label],
  );

  if (!visible) {
    return null;
  }

  return (
    <DialogActionItem
      validators={validators}
      title={translate('Change {label}', { label: settings.label })}
      dialogSize="lg"
      modalComponent={ChangeReleaseDialog}
      resource={resource}
      extraResolve={{ refetch }}
      iconNode={<GitBranchIcon weight="bold" />}
    />
  );
};
