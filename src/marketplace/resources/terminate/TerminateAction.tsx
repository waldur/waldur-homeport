import { WarningOctagonIcon, XCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { marketplaceResourcesTerminate } from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { nameRepeatsProject } from '@/marketplace/orders/actions/OrderSummaryRows';
import { checkOrderCanBeApproved } from '@/marketplace/orders/actions/selectors';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { TenantDestroySubtitle } from '@/openstack/openstack-tenant/actions/TenantDestroySubtitle';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { ClusterDestroySubtitle } from '@/rancher/cluster/actions/ClusterDestroySubtitle';
import { ActionItem } from '@/resource/actions/ActionItem';
import { validateState } from '@/resource/actions/base';
import { useValidators } from '@/resource/actions/useValidators';
import { useCustomer, useProject, useUser } from '@/workspace/hooks';

import { ResourceAction } from '../actions/constants';

const validators = [validateState('OK', 'ERRED', 'Erred')];

/** What terminating takes with it, for the types where that is more than
 * the resource itself. */
const getTerminateSubtitle = (resourceType: string) => {
  if (resourceType === 'OpenStack.Tenant') {
    return <TenantDestroySubtitle />;
  }
  if (resourceType === 'Rancher.Cluster') {
    return <ClusterDestroySubtitle />;
  }
  return null;
};

interface TerminateActionProps {
  resource: any;
  refetch?(): void;
}

export const TerminateAction: FC<TerminateActionProps> = ({
  resource,
  refetch,
}) => {
  const user = useUser();
  const { tooltip, disabled } = useValidators(validators, resource);
  const customer = useCustomer();
  const project = useProject();
  const orderCanBeApproved = checkOrderCanBeApproved(user, customer, project);

  const mutation = useManagedMutation<any, any, void>({
    mutationFn: () =>
      marketplaceResourcesTerminate({
        path: { uuid: resource.marketplace_resource_uuid },
        body: {
          attributes: {
            accepting_terms_of_service: true,
          },
        },
      }),
    successMessage: translate(
      'Resource termination request has been submitted.',
    ),
    errorMessage: translate('Unable to submit resource termination request.'),
    refetch,
    confirmation: {
      title: translate('Terminate resource'),
      body: (
        <>
          <PropertyList hideActions detailsMode termWidth="md">
            {nameRepeatsProject(resource.name, resource.project_name) ? (
              <PropertyItem
                label={translate('Resource / Project')}
                value={resource.project_name}
              />
            ) : (
              <>
                <PropertyItem
                  label={translate('Resource')}
                  value={resource.name}
                />
                <PropertyItem
                  label={translate('Project')}
                  value={resource.project_name}
                />
              </>
            )}
            <PropertyItem
              label={translate('Client organization')}
              value={resource.customer_name}
            />
          </PropertyList>
          <p className="mt-5 mb-0 text-sm text-primary">
            {translate("The resource will stop working and can't be restored.")}
          </p>
          {getTerminateSubtitle(resource.resource_type)}
        </>
      ),
      options: {
        type: 'danger',
        iconNode: <WarningOctagonIcon weight="bold" />,
        positiveButton: orderCanBeApproved
          ? translate('Terminate')
          : translate('Request for a termination'),
        positiveButtonVariant: 'danger',
        // The title and body name the resource, project and organization,
        // which wrap badly in the default narrow confirmation.
        size: 'md',
      },
    },
  });

  if (
    !hasPermission(user, {
      permission: PermissionEnum.TERMINATE_RESOURCE,
      projectId: resource.project_uuid,
      customerId: resource.customer_uuid,
    })
  ) {
    return null;
  }

  return (
    <ActionItem
      title={translate('Terminate')}
      important
      action={() => mutation.mutate()}
      tooltip={tooltip}
      disabled={disabled}
      className="text-danger"
      actionId={ResourceAction.TERMINATE}
      resource={resource}
      iconNode={<XCircleIcon weight="bold" />}
      iconColor="danger"
    />
  );
};
