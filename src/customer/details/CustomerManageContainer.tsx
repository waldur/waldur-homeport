import { UIView } from '@uirouter/react';
import { useMemo } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { CustomerFeatures, MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { canRegisterServiceProviderForCustomer } from '@/marketplace/service-providers/selectors';
import { PageBarTab } from '@/navigation/types';
import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser, useCustomer } from '@/workspace/hooks';
import { checkIsOwnerOrStaff } from '@/workspace/selectors';

const CustomerDetailsPanel = lazyComponent(() =>
  import('./CustomerDetailsPanel').then((module) => ({
    default: module.CustomerDetailsPanel,
  })),
);
const CustomerContactPanel = lazyComponent(() =>
  import('./CustomerContactPanel').then((module) => ({
    default: module.CustomerContactPanel,
  })),
);
const AccessControlTabsContainer = lazyComponent(() =>
  import('./AccessControlTabsContainer').then((module) => ({
    default: module.AccessControlTabsContainer,
  })),
);
const OrganizationRolesList = lazyComponent(() =>
  import('../roles/OrganizationRolesList').then((module) => ({
    default: module.OrganizationRolesList,
  })),
);
const CustomerBillingPanel = lazyComponent(() =>
  import('./CustomerBillingPanel').then((module) => ({
    default: module.CustomerBillingPanel,
  })),
);
const CustomerCallManagerPanel = lazyComponent(() =>
  import('./CustomerCallManagerPanel').then((module) => ({
    default: module.CustomerCallManagerPanel,
  })),
);
const CustomerMarketplacePanel = lazyComponent(() =>
  import('./CustomerMarketplacePanel').then((module) => ({
    default: module.CustomerMarketplacePanel,
  })),
);
const CustomerCreditPanel = lazyComponent(() =>
  import('./CustomerCreditPanel').then((module) => ({
    default: module.CustomerCreditPanel,
  })),
);
const CustomerRemovePanel = lazyComponent(() =>
  import('./CustomerRemovePanel').then((module) => ({
    default: module.CustomerRemovePanel,
  })),
);
const CustomerOrderAutoApproval = lazyComponent(() =>
  import('./CustomerOrderAutoApproval').then((module) => ({
    default: module.CustomerOrderAutoApproval,
  })),
);
const MembershipReviewConfigPage = lazyComponent(() =>
  import('../membership-review/MembershipReviewConfigPage').then((module) => ({
    default: module.MembershipReviewConfigPage,
  })),
);
const ProjectDigestConfigPage = lazyComponent(() =>
  import('../project-digest/ProjectDigestConfigPage').then((module) => ({
    default: module.ProjectDigestConfigPage,
  })),
);

export const CustomerManageContainer = () => {
  const user = useUser();
  const customer = useCustomer();
  const isUserStaff = user?.is_staff;
  const canRegisterServiceProvider = canRegisterServiceProviderForCustomer(
    user,
    customer,
  );
  const userIsOwnerOrStaff = useMemo(
    () => checkIsOwnerOrStaff(customer, user),
    [customer, user],
  );
  // Access control was previously shown to anyone who could reach this page,
  // including users whose only management permission is unrelated (e.g.
  // UPDATE_CUSTOMER). The backend rejects their writes, so this is disclosure
  // rather than a hole, but the tab should follow the permissions it exposes.
  const canManageAccessControl = useMemo(
    () =>
      [
        PermissionEnum.CREATE_ACCESS_SUBNET,
        PermissionEnum.UPDATE_ACCESS_SUBNET,
        PermissionEnum.DELETE_ACCESS_SUBNET,
      ].some((permission) =>
        hasPermission(user, { permission, customerId: customer?.uuid }),
      ),
    [customer, user],
  );
  // As on the project's Order approval tab: who may approve the
  // organization's orders, and staff and support, who read it.
  const canSeeOrderApproval = useMemo(
    () =>
      Boolean(user?.is_staff) ||
      Boolean(user?.is_support) ||
      hasPermission(user, {
        permission: PermissionEnum.APPROVE_ORDER,
        customerId: customer?.uuid,
      }),
    [customer, user],
  );

  const tabs = useMemo<PageBarTab[]>(
    () =>
      [
        {
          key: 'basic-details',
          component: CustomerDetailsPanel,
          title: translate('Basic details'),
        },
        {
          key: 'contact',
          component: CustomerContactPanel,
          title: translate('Contact'),
        },
        canManageAccessControl
          ? {
              key: 'access-control',
              component: AccessControlTabsContainer,
              title: translate('Access control'),
            }
          : null,
        isUserStaff
          ? {
              key: 'roles',
              component: OrganizationRolesList,
              title: translate('Roles'),
            }
          : null,
        {
          key: 'billing',
          component: CustomerBillingPanel,
          title: translate('Billing'),
        },
        isFeatureVisible(
          MarketplaceFeatures.show_call_management_functionality,
        ) && isUserStaff
          ? {
              key: 'call-manager',
              component: CustomerCallManagerPanel,
              title: translate('Call manager'),
            }
          : null,
        customer.is_service_provider || canRegisterServiceProvider
          ? {
              key: 'service-provider',
              component: CustomerMarketplacePanel,
              title: translate('Service provider'),
            }
          : null,
        customer.credit
          ? {
              key: 'credit',
              component: CustomerCreditPanel,
              title: translate('Credit management'),
            }
          : null,
        canSeeOrderApproval
          ? {
              key: 'order-approval',
              component: CustomerOrderAutoApproval,
              title: translate('Order approval'),
            }
          : null,
        userIsOwnerOrStaff &&
        isFeatureVisible(CustomerFeatures.show_project_digest)
          ? {
              key: 'project-digest',
              component: ProjectDigestConfigPage,
              title: translate('Project digest'),
            }
          : null,
        (userIsOwnerOrStaff || user?.is_support) &&
        isFeatureVisible(CustomerFeatures.show_permission_reviews)
          ? {
              key: 'membership-review',
              component: MembershipReviewConfigPage,
              title: translate('Membership review'),
            }
          : null,
        isUserStaff
          ? {
              key: 'remove',
              component: CustomerRemovePanel,
              title: translate('Remove'),
            }
          : null,
      ].filter(Boolean),
    [
      user,
      customer,
      canRegisterServiceProvider,
      canManageAccessControl,
      canSeeOrderApproval,
    ],
  );

  const { tabSpec } = usePageTabsTransmitter(tabs);

  return (
    <UIView
      render={(Component, { key, ...props }) => (
        <Component key={key} {...props} tabSpec={tabSpec} />
      )}
    />
  );
};
