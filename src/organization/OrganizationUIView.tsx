import {
  StateDeclaration,
  UIView,
  useCurrentStateAndParams,
  useRouter,
} from '@uirouter/react';
import classNames from 'classnames';
import { FunctionComponent, useMemo } from 'react';

import { IBreadcrumbItem, TabNav, useBreadcrumbs } from 'waldur-ui';

import { Link } from '@/core/Link';
import { CustomerProfile } from '@/customer/dashboard/CustomerProfile';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { hasProviderRouting } from '@/issues/hooks';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { isDescendantOf } from '@/navigation/useTabs';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import {
  canManageCallsOf,
  canReadCallReportsOf,
} from '@/proposals/callOperators';
import { useUser, useCustomer } from '@/workspace/hooks';
import {
  checkCanAccessServiceProvider,
  checkIsServiceManager,
  checkIsServiceManagerOnly,
  checkIsOwnerOrStaff,
} from '@/workspace/selectors';

const getDashboardState = (
  state: StateDeclaration,
  callManagementState: string,
) => {
  if (state.name === 'organization-manage') {
    return state.name;
  } else if (isDescendantOf('organization', state)) {
    return 'organization.dashboard';
  } else if (isDescendantOf('call-management', state)) {
    return callManagementState;
  } else if (isDescendantOf('marketplace-provider', state)) {
    return 'marketplace-provider-dashboard';
  } else if (isDescendantOf('provider-helpdesk', state)) {
    return 'provider-helpdesk-overview';
  }
  return '';
};

const PageHero = ({ customer }) => {
  const router = useRouter();
  const params = { uuid: customer.uuid };

  const user = useUser();
  const isOwnerOrStaff = checkIsOwnerOrStaff(customer, user);
  // The organization's own pages have nothing to show them; see the selector.
  const isServiceManagerOnly = checkIsServiceManagerOnly(customer);

  const showCallManagement =
    customer?.call_managing_organization_uuid &&
    isFeatureVisible(MarketplaceFeatures.show_call_management_functionality) &&
    canManageCallsOf(user, customer.uuid);
  // The dashboard's figures are refused to an owner without a call role, so
  // the tab opens the call list for them.
  const callManagementState = canReadCallReportsOf(user, customer.uuid)
    ? 'call-management.dashboard'
    : 'call-management.call-list';

  // Permission based, so a custom provider role reaches the workspace too.
  const showServiceProvider =
    customer?.is_service_provider &&
    checkCanAccessServiceProvider(customer, user);

  // Helpdesk is a distinct support-agent domain; surface it as its own mode once
  // a helpdesk is configured. Support-agent-only visibility (a support user with
  // no org role) needs a backend membership flag and is a follow-up; for now
  // owners/service-managers/staff/support see it.
  const showHelpdesk =
    hasProviderRouting() &&
    customer?.has_active_helpdesk &&
    (isOwnerOrStaff ||
      checkIsServiceManager(customer, user) ||
      user?.is_support);

  const canViewCustomerManagement =
    // Can update customer details
    hasPermission(user, {
      permission: PermissionEnum.UPDATE_CUSTOMER,
      customerId: customer.uuid,
    }) ||
    // Can view/manage access control
    hasPermission(user, {
      permission: PermissionEnum.LIST_CUSTOMER_USERS,
      customerId: customer.uuid,
    }) ||
    hasPermission(user, {
      permission: PermissionEnum.CREATE_ACCESS_SUBNET,
      customerId: customer.uuid,
    }) ||
    hasPermission(user, {
      permission: PermissionEnum.UPDATE_ACCESS_SUBNET,
      customerId: customer.uuid,
    }) ||
    hasPermission(user, {
      permission: PermissionEnum.DELETE_ACCESS_SUBNET,
      customerId: customer.uuid,
    }) ||
    // Can register service provider
    hasPermission(user, {
      permission: PermissionEnum.REGISTER_SERVICE_PROVIDER,
      customerId: customer.uuid,
    }) ||
    // Is staff or support (can access call manager and remove)
    user?.is_staff ||
    user?.is_support;

  const showTabs =
    showCallManagement ||
    showServiceProvider ||
    showHelpdesk ||
    canViewCustomerManagement;

  const dashboardState = getDashboardState(
    router.globals.current,
    callManagementState,
  );

  return (
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-[1.25rem]')}>
      {showTabs && (
        <TabNav
          activeKey={dashboardState}
          className="mb-3"
          items={[
            !isServiceManagerOnly && {
              key: 'organization.dashboard',
              title: translate('Customer'),
              testId: 'organization-tab-customer',
            },
            showCallManagement && {
              key: callManagementState,
              title: translate('Call management'),
              testId: 'organization-tab-call-management',
            },
            showServiceProvider && {
              key: 'marketplace-provider-dashboard',
              title: translate('Service provider'),
              testId: 'organization-tab-service-provider',
            },
            showHelpdesk && {
              key: 'provider-helpdesk-overview',
              title: translate('Helpdesk'),
              testId: 'organization-tab-helpdesk',
            },
            canViewCustomerManagement && {
              key: 'organization-manage',
              title: translate('Edit'),
              testId: 'organization-tab-edit',
            },
          ]
            .filter(Boolean)
            .map((item) => ({
              ...item,
              link: <Link state={item.key} params={params} />,
            }))}
        />
      )}
      <CustomerProfile
        customer={customer}
        fromServiceProvider={
          dashboardState === 'marketplace-provider-dashboard'
        }
      />
    </div>
  );
};

type HeroCustomer = NonNullable<ReturnType<typeof useCustomer>>;

const WithHeroContent = ({
  customer,
  ...props
}: { customer: HeroCustomer } & Record<string, unknown>) => {
  const { getOrganizationsBreadcrumbItem } = usePresetBreadcrumbItems();

  const breadcrumbItems = useMemo<IBreadcrumbItem[]>(
    () => [
      getOrganizationsBreadcrumbItem(),
      {
        key: 'organization',
        text: customer?.name || '',
        active: true,
      },
    ],

    [customer],
  );
  useBreadcrumbs(breadcrumbItems);

  return (
    <>
      <LayoutSlot name="hero">
        <PageHero customer={customer} />
      </LayoutSlot>
      <UIView {...props} />
    </>
  );
};

const WithHero = (props) => {
  const customer = useCustomer();

  if (!customer) {
    return null;
  }

  return <WithHeroContent {...props} customer={customer} />;
};

export const OrganizationUIView: FunctionComponent = (props) => {
  const { state } = useCurrentStateAndParams();

  if (state.data?.skipHero) {
    return <UIView {...props} />;
  }
  return <WithHero {...props} />;
};
