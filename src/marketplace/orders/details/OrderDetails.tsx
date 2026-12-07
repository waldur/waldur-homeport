import classNames from 'classnames';
import { FunctionComponent, useMemo } from 'react';
import { Form } from 'react-final-form';
import { Resource } from 'waldur-js-client';

import { IBreadcrumbItem, useBreadcrumbs } from 'waldur-ui';

import { PublicDashboardHero } from '@/dashboard/hero/PublicDashboardHero';
import { translate } from '@/i18n';
import { RefreshButton } from '@/marketplace/common/RefreshButton';
import { getFormLimitParser } from '@/marketplace/common/registry';
import { PlanSection } from '@/marketplace/details/plan/PlanSection';
import { OrderErredView } from '@/marketplace/resources/resource-pending/OrderErredView';
import { OrderInProgressView } from '@/marketplace/resources/resource-pending/OrderInProgressView';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { useTitle } from '@/navigation/title';
import { PageBarTab } from '@/navigation/types';
import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

import { OrderActionsButton } from '../actions/OrderActionsButton';
import { shouldLinkProviderResource } from '../utils';

import { ErrorDetailsTab } from './ErrorDetailsTab';
import { LimitsSection } from './LimitsSection';
import { OrderAccordion } from './OrderAccordion';
import { OrderBreadcrumbPopover } from './OrderBreadcrumbPopover';
import { OrderDetailsHeaderBody } from './OrderDetailsHeaderBody';
import { OrderDetailsHeaderTitle } from './OrderDetailsHeaderTitle';
import { OrderMetadataTab } from './OrderMetadataTab';
import { OrderReviewButton } from './OrderReviewButton';
import { OrderSummaryTab } from './OrderSummaryTab';
import { OutputTab } from './OutputTab';
import { ProjectBreadcrumbPopover } from './ProjectBreadcrumbPopover';
import { ProviderConsumerInfoTab } from './ProviderConsumerInfoTab';
import { RejectionDetailsTab } from './RejectionDetailsTab';
import { ResourceBreadcrumbPopover } from './ResourceBreadcrumbPopover';
import { ResourceRenewal } from './type-based/ResourceRenewal';
import { UserSubmittedFieldsTab } from './UserSubmittedFieldsTab';

import '@/core/CustomCard.scss';

const getOrderPageTabs = (props: OrderDetailsProps): PageBarTab[] => {
  const tabs = [
    {
      key: 'summary',
      title: translate('Summary'),
      component: () => (
        <OrderSummaryTab order={props.order} offering={props.offering} />
      ),
    },
    {
      key: 'metadata',
      title: translate('Metadata'),
      component: () => (
        <OrderMetadataTab order={props.order} offering={props.offering} />
      ),
    },
    {
      key: 'user-submitted-fields',
      title: translate('User submitted fields'),
      component: () => (
        <UserSubmittedFieldsTab order={props.order} offering={props.offering} />
      ),
    },
    {
      key: 'accounting',
      title: translate('Accounting'),
      component: () => {
        const isRenewal =
          props.order.type === 'Update' &&
          (props.order.attributes as any)?.action === 'renew';
        return isRenewal ? (
          <div className="flex flex-col gap-2.5">
            <ResourceRenewal order={props.order} offering={props.offering} />
          </div>
        ) : (
          <PlanSection offering={props.offering} order={props.order} />
        );
      },
    },
    {
      key: 'limits',
      title: translate('Limits'),
      component: () => {
        const limitParser = getFormLimitParser(props.order.offering_type);
        const limits = limitParser(props.order.limits);
        return (
          <LimitsSection
            components={props.offering.components}
            limits={limits}
            order={props.order}
            offering={props.offering}
          />
        );
      },
    },
  ];

  // Only show Provider info tab when provider has sent a message or attachment
  if (props.order.provider_message || props.order.provider_message_attachment) {
    tabs.push({
      key: 'provider-info',
      title: translate('Provider info'),
      component: () => (
        <ProviderConsumerInfoTab
          order={props.order}
          offering={props.offering}
          refetch={props.refetch}
        />
      ),
    });
  }

  // Only show Output tab if there is output
  if (props.order.output) {
    tabs.push({
      key: 'output',
      title: translate('Output'),
      component: () => <OutputTab order={props.order} />,
    });
  }

  // Only show Error details tab if there are errors
  if (props.order.error_message) {
    tabs.push({
      key: 'error-details',
      title: translate('Error details'),
      component: () => <ErrorDetailsTab order={props.order} />,
    });
  }

  // Only show Rejection details tab if there are rejection comments
  if (
    props.order.consumer_rejection_comment ||
    props.order.provider_rejection_comment
  ) {
    tabs.push({
      key: 'rejection-details',
      title: translate('Rejection details'),
      component: () => <RejectionDetailsTab order={props.order} />,
    });
  }

  return tabs.filter(Boolean);
};

interface OrderDetailsProps {
  offering: any;
  order: any;
  resource: Resource;
  limits: any;
  refetch: any;
  isRefetching: boolean;
}

const PageHero = ({ isRefetching, ...props }: OrderDetailsProps) => {
  return (
    <>
      {props.resource.order_in_progress ? (
        <OrderInProgressView
          customerView
          resource={props.resource}
          offering={props.offering}
          refetch={props.refetch}
        />
      ) : props.resource.creation_order ? (
        <OrderErredView resource={props.resource} />
      ) : null}

      <PublicDashboardHero
        hideQuickSection
        cardBordered
        className={classNames(
          PAGE_CONTAINER_CLASSNAME,
          'my-[1.25rem] print:hidden',
        )}
        logo={props.offering.thumbnail}
        logoAlt={props.offering.name}
        logoTooltip={props.offering.name}
        logoCircle
        title={<OrderDetailsHeaderTitle order={props.order} />}
        actions={
          <>
            <RefreshButton refetch={props.refetch} isLoading={isRefetching} />

            {props.order.attachment &&
            props.order.state === 'pending-provider' ? (
              <OrderReviewButton order={props.order} loadData={props.refetch} />
            ) : (
              <OrderActionsButton
                order={props.order}
                offering={props.offering}
                loadData={props.refetch}
              />
            )}
          </>
        }
      >
        <OrderDetailsHeaderBody order={props.order} offering={props.offering} />
      </PublicDashboardHero>
    </>
  );
};

export const OrderDetails: FunctionComponent<OrderDetailsProps> = (props) => {
  useTitle(translate('Order details'));

  const {
    getOrganizationsBreadcrumbItem,
    getOrganizationBreadcrumbItem,
    getOrganizationProjectsBreadcrumbItem,
  } = usePresetBreadcrumbItems();

  const user = useUser();
  const canActAsProvider = useMemo(
    () =>
      hasPermission(user, {
        permission: PermissionEnum.APPROVE_ORDER,
        customerId: props.order?.provider_uuid,
        offeringId: props.order?.offering_uuid,
      }),
    [user, props.order?.provider_uuid, props.order?.offering_uuid],
  );
  const linkProviderResource = useMemo(
    () => shouldLinkProviderResource(user, props.order),
    [user, props.order],
  );

  const breadcrumbItems = useMemo<IBreadcrumbItem[]>(() => {
    const order = props.order;
    if (!order) return [];
    return [
      getOrganizationsBreadcrumbItem(),
      getOrganizationBreadcrumbItem({
        uuid: order.customer_uuid,
        name: order.customer_name,
      }),
      getOrganizationProjectsBreadcrumbItem(order.customer_uuid, {}),
      {
        key: 'project.dashboard',
        text: order.project_name,
        to: 'project.dashboard',
        params: { uuid: order.project_uuid },
        dropdown: (close) => (
          <ProjectBreadcrumbPopover order={order} close={close} />
        ),
        truncate: true,
      },
      {
        key: 'project.resources',
        text: order.category_title,
        to: 'project.resources',
        params: { uuid: order.project_uuid },
      },
      linkProviderResource
        ? {
            key: 'resource',
            text: order.resource_name,
            to: 'marketplace-provider-resource-details',
            params: {
              uuid: order.provider_uuid,
              resource_uuid: order.marketplace_resource_uuid,
            },
            truncate: true,
            tooltipText: `${order.category_title}: ${order.resource_name}`,
          }
        : {
            key: 'resource',
            text: order.resource_name,
            to: 'marketplace-resource-details',
            params: { resource_uuid: order.marketplace_resource_uuid },
            dropdown: (close) => (
              <ResourceBreadcrumbPopover order={order} close={close} />
            ),
            truncate: true,
            tooltipText: `${order.category_title}: ${order.resource_name}`,
          },
      // A provider arriving from their Orders table would otherwise have no way
      // back to it: the rest of this trail is the customer's project hierarchy.
      canActAsProvider && {
        key: 'marketplace-provider-orders',
        text: translate('Orders'),
        to: 'marketplace-provider-orders',
        params: { uuid: order.provider_uuid },
      },
      {
        key: 'order',
        text:
          (order.attributes?.name || translate('Order')) +
          ' (' +
          order.type +
          ')',
        dropdown: (close) => (
          <OrderBreadcrumbPopover order={order} close={close} />
        ),
        active: true,
        truncate: true,
      },
    ].filter(Boolean) as IBreadcrumbItem[];
  }, [props.order, canActAsProvider, linkProviderResource]);
  useBreadcrumbs(breadcrumbItems);

  const tabs = useMemo(
    () => getOrderPageTabs(props),
    [props.order, props.offering, props.limits],
  );
  const {
    tabSpec: { component: Component },
  } = usePageTabsTransmitter(tabs);

  return (
    <>
      <LayoutSlot name="hero">
        <PageHero {...props} isRefetching={props.isRefetching} />
      </LayoutSlot>
      <Form onSubmit={() => {}}>
        {() => (
          <>
            <Component />
            <OrderAccordion {...props} loadData={props.refetch} />
          </>
        )}
      </Form>
    </>
  );
};
