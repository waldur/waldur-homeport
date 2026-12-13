import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  marketplaceProviderOfferingsSyncResources,
  ProviderOfferingDetails,
} from 'waldur-js-client';

import { Menu } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { getServiceProviderByCustomer } from '@/marketplace/common/api';
import { isAgentConfigurationVisible } from '@/marketplace/offerings/update/integration/agentConfiguration';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

import { isSiteAgentOfferingType } from './constants';
import { CreateAgentTokenMenuItem } from './CreateAgentTokenMenuItem';

const SiteAgentConfigDialog = lazyComponent(() =>
  import('./SiteAgentConfigDialog').then((m) => ({
    default: m.SiteAgentConfigDialog,
  })),
);

const ConfigurationChecksDialog = lazyComponent(() =>
  import('./ConfigurationChecksDialog').then((m) => ({
    default: m.ConfigurationChecksDialog,
  })),
);

const LdapAgentEnvDialog = lazyComponent(() =>
  import('./LdapAgentEnvDialog').then((m) => ({
    default: m.LdapAgentEnvDialog,
  })),
);

interface SlurmOfferingActionsProps {
  offering: ProviderOfferingDetails;
}

export const SlurmOfferingActions: FC<SlurmOfferingActionsProps> = ({
  offering,
}) => {
  const { openDialog } = useModal();
  const user = useUser();

  const { data: serviceProvider, isLoading } = useQuery({
    queryKey: ['service-provider', offering.customer_uuid],
    queryFn: () =>
      getServiceProviderByCustomer({ customer_uuid: offering.customer_uuid }),
    enabled: !!offering.customer_uuid,
  });

  const openSiteAgentConfig = () => {
    if (!serviceProvider) return;
    openDialog(SiteAgentConfigDialog, {
      resolve: {
        provider: {
          uuid: serviceProvider.uuid,
          customer_uuid: serviceProvider.customer_uuid,
          customer_name: serviceProvider.customer_name,
        },
        fixedOffering: {
          uuid: offering.uuid,
          name: offering.name,
        },
      },
      size: 'lg',
    });
  };

  const openConfigurationChecks = () =>
    openDialog(ConfigurationChecksDialog, {
      resolve: { offering: { uuid: offering.uuid, name: offering.name } },
      size: 'lg',
    });

  const openLdapAgentEnv = () => {
    openDialog(LdapAgentEnvDialog, {
      resolve: {
        offering: {
          uuid: offering.uuid,
          name: offering.name,
        },
      },
      size: 'lg',
    });
  };

  const { mutate: syncResources, isPending: isSyncPending } =
    useManagedMutation<unknown, unknown, void>({
      mutationFn: () =>
        marketplaceProviderOfferingsSyncResources({
          path: { uuid: offering.uuid },
        }),
      successMessage: translate('Resource synchronization has been requested.'),
      errorMessage: translate('Unable to request resource synchronization.'),
      // Triggered from a dropdown action, not from inside a modal, so the
      // success handler must not close the surrounding dialog.
      closeModal: false,
      confirmation: {
        title: translate('Synchronize resources'),
        body: translate(
          'The site agent will reconcile all resources of offering {name} with the backend: missing accounts will be recreated and user memberships and limits will be re-applied. Are you sure?',
          { name: offering.name },
        ),
        options: {
          type: 'warning',
          positiveButton: translate('Synchronize'),
          negativeButton: translate('Cancel'),
        },
      },
    });

  const canSyncResources = hasPermission(user, {
    permission: PermissionEnum.UPDATE_OFFERING_INTEGRATION,
    customerId: offering.customer_uuid,
  });

  const showSiteAgentConfig = isSiteAgentOfferingType(offering.type);
  const showLdapAgentEnv =
    !!offering.plugin_options?.service_provider_can_create_offering_user;

  if (!showSiteAgentConfig && !showLdapAgentEnv) return null;

  return (
    <Menu>
      <Menu.TriggerButton disabled={isLoading}>
        {translate('Actions')}
      </Menu.TriggerButton>
      <Menu.Content look="actions" side="bottom" align="end">
        {showSiteAgentConfig && (
          <Menu.Item
            onSelect={openSiteAgentConfig}
            disabled={!serviceProvider}
            tooltip={
              !serviceProvider
                ? translate('Service provider not found for this offering.')
                : undefined
            }
          >
            {translate('Generate Site Agent Config')}
          </Menu.Item>
        )}
        {showSiteAgentConfig && isAgentConfigurationVisible(offering) && (
          <Menu.Item
            onSelect={openConfigurationChecks}
            data-testid="check-configuration"
          >
            {translate('Check configuration')}
          </Menu.Item>
        )}
        {showSiteAgentConfig && (
          <CreateAgentTokenMenuItem offering={offering} />
        )}
        {showLdapAgentEnv && (
          <Menu.Item onSelect={openLdapAgentEnv}>
            {translate('Generate LDAP Agent Env')}
          </Menu.Item>
        )}
        {showSiteAgentConfig && canSyncResources && (
          <Menu.Item
            onSelect={() => syncResources()}
            disabled={isSyncPending}
            tooltip={
              isSyncPending
                ? translate('Resource synchronization is in progress…')
                : undefined
            }
          >
            {translate('Synchronize resources')}
          </Menu.Item>
        )}
      </Menu.Content>
    </Menu>
  );
};
