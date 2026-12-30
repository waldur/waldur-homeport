import { useQuery } from '@tanstack/react-query';
import {
  BasePublicPlan,
  marketplaceResourcesOfferingRetrieve,
  OfferingComponent,
  OpenStackFlavor,
  openstackTenantsRetrieve,
  PublicOfferingDetails,
} from 'waldur-js-client';

import { UI_STALE_TIME } from '@/core/constants';
import { getScheduledPrice } from '@/marketplace/details/plan/scheduledPrice';
import { TENANT_TYPE } from '@/openstack/constants';

interface GpuBilling {
  components: Pick<OfferingComponent, 'type' | 'name'>[];
  plan?: Pick<BasePublicPlan, 'prices' | 'future_prices'>;
}

export interface FlavorGpu {
  type: string;
  name: string;
  count: number;
  /** Price of all of the flavor's GPUs of this model for one hour. */
  hourlyPrice: number;
  /** The hourly price from the 1st of next month, if it changes then. */
  scheduledHourlyPrice?: number;
}

/**
 * How the VPC a virtual machine is created in bills GPUs, or null when it does
 * not: the machine is charged on the VPC, by the VPC's plan.
 */
export const useGpuBilling = (
  offering: Pick<PublicOfferingDetails, 'scope_uuid' | 'type'>,
) =>
  useQuery({
    queryKey: ['tenant-gpu-billing', offering.scope_uuid],
    queryFn: async (): Promise<GpuBilling | null> => {
      const tenant = (
        await openstackTenantsRetrieve({ path: { uuid: offering.scope_uuid } })
      ).data;
      if (
        !tenant.marketplace_offering_plugin_options?.bill_flavor_gpus ||
        !tenant.marketplace_resource_uuid
      ) {
        return null;
      }
      const vpcOffering = (
        await marketplaceResourcesOfferingRetrieve({
          path: { uuid: tenant.marketplace_resource_uuid },
        })
      ).data;
      return {
        components: vpcOffering.components.filter(
          (component) => component.billing_type === 'usage',
        ),
        plan: vpcOffering.plans.find(
          (plan) => plan.uuid === tenant.marketplace_plan_uuid,
        ),
      };
    },
    enabled: Boolean(offering.scope_uuid) && offering.type !== TENANT_TYPE,
    staleTime: UI_STALE_TIME,
  }).data ?? null;

/** The GPUs a flavor gives, named and priced as the VPC bills them. */
export const getFlavorGpus = (
  flavor: Pick<OpenStackFlavor, 'pci_aliases'> | null | undefined,
  billing: GpuBilling | null,
): FlavorGpu[] =>
  Object.entries(flavor?.pci_aliases ?? {}).map(([type, count]) => {
    const component = billing?.components.find((item) => item.type === type);
    const scheduled =
      component && billing.plan
        ? getScheduledPrice(billing.plan, type)
        : undefined;
    return {
      type,
      name: component?.name ?? type,
      count,
      hourlyPrice: component
        ? (Number(billing.plan?.prices?.[type]) || 0) * count
        : 0,
      scheduledHourlyPrice:
        scheduled === undefined ? undefined : scheduled * count,
    };
  });

export const formatFlavorGpus = (gpus: FlavorGpu[]) =>
  gpus.map((gpu) => `${gpu.count} × ${gpu.name}`).join(', ');
