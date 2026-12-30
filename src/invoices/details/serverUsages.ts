import { useQuery } from '@tanstack/react-query';
import {
  marketplaceOpenstackServerUsagesList,
  ServerComponentUsage,
} from 'waldur-js-client';

import { getAllPages } from '@/core/api';
import { TENANT_TYPE } from '@/openstack/constants';

import { Invoice, InvoiceItem } from '../types';

import { isAdjustmentItem } from './utils';

const isTenantUsageItem = (item: InvoiceItem) =>
  item.billing_type === 'usage' &&
  item.details?.offering_type === TENANT_TYPE &&
  !isAdjustmentItem(item);

/** GPU hours by virtual machine for the lines of one VPC on an invoice. */
export const useServerUsages = (
  invoice: Pick<Invoice, 'year' | 'month'>,
  items: InvoiceItem[],
): ServerComponentUsage[] => {
  const resourceUuid = items.find(isTenantUsageItem)?.resource_uuid;
  const { data } = useQuery({
    queryKey: [
      'invoice-server-usages',
      resourceUuid,
      invoice.year,
      invoice.month,
    ],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceOpenstackServerUsagesList({
          query: {
            page,
            resource_uuid: resourceUuid,
            billing_period_year: invoice.year,
            billing_period_month: invoice.month,
          },
        }),
      ),
    enabled: Boolean(resourceUuid),
  });
  return data ?? [];
};

const plain = (uuid: string | null | undefined) => uuid?.replace(/-/g, '');

/** The machines behind one invoice line: of its component and its plan. */
export const getItemServerUsages = (
  item: InvoiceItem,
  usages: ServerComponentUsage[],
): ServerComponentUsage[] =>
  isTenantUsageItem(item)
    ? usages.filter(
        (usage) =>
          usage.component_type === item.details.offering_component_type &&
          plain(usage.plan_uuid) === plain(item.details.plan_uuid),
      )
    : [];
