import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  customersListUsersList,
  eventsList,
  invoiceItemsList,
  keysList,
  keysRetrieve,
  marketplacePublicOfferingsRetrieve,
  marketplaceOrdersList,
  marketplaceOrdersRetrieve,
  marketplaceResourcesList,
  marketplaceResourcesOfferingForSubresourcesList,
  marketplaceResourcesRetrieve,
  OrderState,
  OpenStackInstance,
  openstackFlavorsList,
  openstackFlavorsRetrieve,
  openstackImagesList,
  openstackImagesRetrieve,
  openstackInstancesList,
  openstackInstancesRetrieve,
  openstackSecurityGroupsList,
  openstackSubnetsList,
  openstackSubnetsRetrieve,
  projectsList,
  Project,
  projectsListUsersList,
  rancherClustersList,
  rancherProjectsList,
  rolesList,
  Resource,
  usersMeRetrieve,
} from 'waldur-js-client';

import { approvalRules } from './approval';
import { monthCost } from './pricing';
import { isObjectStorage, useInfrastructureSettings } from './settings';
import { isTransitional } from './vm';

/** Every query of this app starts with this key; a mutation refetches them. */
export const QUERY_KEY = 'my-infrastructure';

/** The marketplace types of the platform this slice knows about. */
export const TENANT_TYPE = 'OpenStack.Tenant';
export const INSTANCE_TYPE = 'OpenStack.Instance';

/** States in which a preordered platform exists for the project. */
const LIVE_STATES: Resource['state'][] = ['OK', 'Updating', 'Erred'];

export const useProjects = () =>
  useQuery({
    queryKey: [QUERY_KEY, 'projects'],
    queryFn: () =>
      getAllPages((page) =>
        projectsList({
          query: { page, page_size: MAX_PAGE_SIZE, o: ['name'] },
        }),
      ),
  });

/**
 * The project's compute quotas: the OpenStack tenants ordered for it. A
 * project normally has one; more than one is shown as more than one card.
 */
export const useTenants = (projectUuid?: string) => {
  const { tenantOfferings } = useInfrastructureSettings();
  return useQuery({
    queryKey: [QUERY_KEY, 'tenants', projectUuid, tenantOfferings],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceResourcesList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            project_uuid: projectUuid,
            offering_type: TENANT_TYPE,
            ...(tenantOfferings.length
              ? { offering_uuid: tenantOfferings }
              : {}),
            state: LIVE_STATES,
          },
        }),
      ),
    enabled: !!projectUuid,
  });
};

/**
 * The project's object storage (see `isObjectStorage`). Buckets are browsed
 * through one of each resource's API keys (waldur-s3-browser).
 */
export const useObjectStorage = (projectUuid?: string) => {
  const settings = useInfrastructureSettings();
  const { objectStorageOfferings } = settings;
  return useQuery({
    queryKey: [
      QUERY_KEY,
      'object-storage',
      projectUuid,
      objectStorageOfferings,
    ],
    queryFn: async () =>
      (
        await getAllPages((page) =>
          marketplaceResourcesList({
            query: {
              page,
              page_size: MAX_PAGE_SIZE,
              project_uuid: projectUuid,
              ...(objectStorageOfferings.length
                ? { offering_uuid: objectStorageOfferings }
                : {}),
              state: LIVE_STATES,
            },
          }),
        )
      ).filter((resource) => isObjectStorage(resource, settings)),
    enabled: !!projectUuid && settings.showObjectStorage,
  });
};

/**
 * The offering a VM is ordered from on top of a tenant: the portal finds it
 * the same way (AddResourceButton). Its scope is the tenant, which is where
 * flavors, images and subnets come from; its plan is what the order names.
 */
export const useInstanceOffering = (tenant?: Resource) =>
  useQuery({
    queryKey: [QUERY_KEY, 'instance-offering', tenant?.uuid],
    queryFn: async () => {
      const { data: offerings } =
        await marketplaceResourcesOfferingForSubresourcesList({
          path: { uuid: tenant.uuid },
        });
      const match = offerings.find(
        (offering) => offering.type === INSTANCE_TYPE,
      );
      if (!match) {
        return null;
      }
      const { data } = await marketplacePublicOfferingsRetrieve({
        path: { uuid: match.uuid },
      });
      return data;
    },
    enabled: !!tenant?.uuid,
  });

/** What the create form offers, all scoped to the tenant (`scopeUuid`). */
export const useCreateVmOptions = (scopeUuid?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'vm-options', scopeUuid],
    queryFn: async () => {
      const paging = { page_size: MAX_PAGE_SIZE };
      const tenant_uuid = scopeUuid;
      const { data: user } = await usersMeRetrieve();
      const [flavors, images, subnets, defaultSecurityGroups, keys] =
        await Promise.all([
          getAllPages((page) =>
            openstackFlavorsList({
              query: { ...paging, page, tenant_uuid, o: ['cores'] },
            }),
          ),
          getAllPages((page) =>
            openstackImagesList({
              query: { ...paging, page, tenant_uuid, is_rescue_image: false },
            }),
          ),
          getAllPages((page) =>
            openstackSubnetsList({ query: { ...paging, page, tenant_uuid } }),
          ),
          getAllPages((page) =>
            openstackSecurityGroupsList({
              query: { ...paging, page, tenant_uuid, name: 'default' },
            }),
          ),
          getAllPages((page) =>
            keysList({ query: { ...paging, page, user_uuid: user.uuid } }),
          ),
        ]);
      return { flavors, images, subnets, defaultSecurityGroups, keys };
    },
    enabled: !!scopeUuid,
  });

/** The project's Kubernetes clusters (Rancher), preordered like the quota. */
export const useClusters = (projectUuid?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'clusters', projectUuid],
    queryFn: () =>
      getAllPages((page) =>
        rancherClustersList({
          query: { page, page_size: MAX_PAGE_SIZE, project_uuid: projectUuid },
        }),
      ),
    enabled: !!projectUuid,
  });

/** A cluster's Rancher projects by URL: a namespace names its project by URL. */
export const useClusterProjectNames = (clusterUuid?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'cluster-projects', clusterUuid],
    queryFn: async () => {
      const projects = await getAllPages((page) =>
        rancherProjectsList({
          query: { page, page_size: MAX_PAGE_SIZE, cluster_uuid: clusterUuid },
        }),
      );
      return Object.fromEntries(projects.map((item) => [item.url, item.name]));
    },
    enabled: !!clusterUuid,
  });

/**
 * What the project was billed for in one month. A project member sees these
 * only when the organisation shares billing details with its projects
 * (display_billing_info_in_projects); otherwise the list is empty.
 */
export const useProjectInvoiceItems = (
  projectUuid: string,
  year: number,
  month: number,
) =>
  useQuery({
    queryKey: [QUERY_KEY, 'invoice-items', projectUuid, year, month],
    queryFn: () =>
      getAllPages((page) =>
        invoiceItemsList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            project_uuid: projectUuid,
            year,
            month,
          },
        }),
      ),
  });

/**
 * Every marketplace resource of the project, terminated ones included (they
 * can still be billed this month), by URL: an invoice item names its resource
 * by URL only.
 */
export const useProjectResourcesByUrl = (projectUuid: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'resources-by-url', projectUuid],
    queryFn: async () => {
      const resources = await getAllPages((page) =>
        marketplaceResourcesList({
          query: { page, page_size: MAX_PAGE_SIZE, project_uuid: projectUuid },
        }),
      );
      return new Map(resources.map((resource) => [resource.url, resource]));
    },
  });

/** Order states in which a VM was asked for and is not being built yet. */
const WAITING_ORDER_STATES: OrderState[] = [
  'pending-consumer',
  'pending-project',
  'pending-provider',
  'pending-start-date',
];

/**
 * A VM asked for that has no VM yet: its order waits for someone, or is
 * approved and running but has not made the VM. Once it has, the VM list
 * shows it, so it leaves the requested ones.
 */
export const isNotBuilt = (
  resource: Pick<Resource, 'order_in_progress' | 'resource_uuid'>,
) =>
  WAITING_ORDER_STATES.includes(resource.order_in_progress?.state) ||
  (resource.order_in_progress?.state === 'executing' &&
    !resource.resource_uuid);

/**
 * VMs asked for in the project that have no VM yet: the order is waiting for
 * a project manager, the provider or a start date. They are marketplace
 * resources in Creating, visible to the person who asked; the order itself
 * is not, to a project member.
 */
export const useRequestedVms = (projectUuid: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'requested-vms', projectUuid],
    // Being set up turns into a VM on the backend's time: look again.
    refetchInterval: (query) =>
      query.state.data?.some(
        (resource) => resource.order_in_progress?.state === 'executing',
      )
        ? 5_000
        : false,
    queryFn: async () => {
      const resources = await getAllPages((page) =>
        marketplaceResourcesList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            project_uuid: projectUuid,
            offering_type: INSTANCE_TYPE,
            state: ['Creating'],
          },
        }),
      );
      return resources.filter(isNotBuilt);
    },
  });

/**
 * One VM, as its compute quota knows it. `shouldPoll` checks again every 5 s
 * while it holds: the backend changes a VM's state on its own time.
 */
export const useVm = (
  uuid: string,
  shouldPoll?: (vm: OpenStackInstance) => boolean,
) =>
  useQuery({
    queryKey: [QUERY_KEY, 'vm', uuid],
    queryFn: async () =>
      (await openstackInstancesRetrieve({ path: { uuid } })).data,
    refetchInterval: (query) =>
      shouldPoll && query.state.data && shouldPoll(query.state.data)
        ? 5_000
        : false,
  });

/**
 * A marketplace resource: who asked for it, who approved, what it is on.
 * `pollWhileBuilding` checks again every 10 s while its order is running, so
 * a page waiting for the VM sees it appear.
 */
export const useMarketplaceResource = (
  uuid?: string,
  pollWhileBuilding = false,
) =>
  useQuery({
    queryKey: [QUERY_KEY, 'resource', uuid],
    queryFn: async () =>
      (await marketplaceResourcesRetrieve({ path: { uuid } })).data,
    enabled: !!uuid,
    refetchInterval: (query) =>
      pollWhileBuilding &&
      query.state.data?.order_in_progress?.state === 'executing'
        ? 10_000
        : false,
  });

/**
 * What a resource was billed for in one month, from the invoice. Visible to a
 * project member only where the organisation shares billing with projects.
 */
export const useResourceInvoiceItems = (
  resourceUuid: string | undefined,
  year: number,
  month: number,
) =>
  useQuery({
    queryKey: [QUERY_KEY, 'resource-items', resourceUuid, year, month],
    queryFn: () =>
      getAllPages((page) =>
        invoiceItemsList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            resource_uuid: resourceUuid,
            year,
            month,
          },
        }),
      ),
    enabled: !!resourceUuid,
  });

/** The newest events about a scope (a resource's URL). */
export const useScopeEvents = (scopeUrl?: string, count = 5) =>
  useQuery({
    queryKey: [QUERY_KEY, 'events', scopeUrl, count],
    queryFn: async () =>
      (await eventsList({ query: { scope: scopeUrl, page_size: count } })).data,
    enabled: !!scopeUrl,
  });

/** The current user's active roles and staff flag, by scope. */
export const useMyRoles = () =>
  useQuery({
    queryKey: [QUERY_KEY, 'my-roles'],
    queryFn: async () => (await usersMeRetrieve()).data,
    staleTime: 5 * 60_000,
  });

/** The last path segment of an API URL: the object's uuid. */
const uuidOfUrl = (url?: string | null) =>
  url?.split('/').filter(Boolean).pop();

/**
 * Names for what a VM request asked for. The request keeps the size, image,
 * network and key by URL; each is looked up once.
 */
export const useRequestedVmChoices = (
  attributes?: Record<string, unknown> | null,
) =>
  useQuery({
    queryKey: [QUERY_KEY, 'requested-choices', attributes],
    queryFn: async () => {
      const ports = (attributes?.ports as { subnet?: string }[]) ?? [];
      const get = async <T>(
        url: unknown,
        fetch: (uuid: string) => Promise<{ data?: T }>,
      ): Promise<T | undefined> => {
        const uuid = typeof url === 'string' ? uuidOfUrl(url) : undefined;
        if (!uuid) return undefined;
        try {
          return (await fetch(uuid)).data;
        } catch {
          return undefined;
        }
      };
      const [flavor, image, subnet, key] = await Promise.all([
        get(attributes?.flavor, (uuid) =>
          openstackFlavorsRetrieve({ path: { uuid } }),
        ),
        get(attributes?.image, (uuid) =>
          openstackImagesRetrieve({ path: { uuid } }),
        ),
        get(ports[0]?.subnet, (uuid) =>
          openstackSubnetsRetrieve({ path: { uuid } }),
        ),
        get(attributes?.ssh_public_key, (uuid) =>
          keysRetrieve({ path: { uuid } }),
        ),
      ]);
      return { flavor, image, subnet, key };
    },
    enabled: !!attributes,
  });

/**
 * Whether the current user may approve the order waiting on a resource. The
 * backend answers it: who approves is a permission each deployment hands to
 * its own roles (an organisation owner here, a project manager there).
 */
export const useCanApproveOrder = (resourceUuid?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'can-approve', resourceUuid],
    queryFn: async () => {
      const { data } = await marketplaceOrdersList({
        query: {
          can_approve_as_consumer: true,
          resource_uuid: resourceUuid,
          page_size: 1,
        },
      });
      return (data ?? []).length > 0;
    },
    enabled: !!resourceUuid,
  });

/**
 * Who approves new VMs in a project, and whether the current user's own
 * requests skip approval: the backend's rule, from the roles' permissions
 * and the people holding them in the project and its organisation.
 */
export const useApprovalRules = (
  project: Pick<Project, 'uuid' | 'customer_uuid'>,
) =>
  useQuery({
    queryKey: [QUERY_KEY, 'approval', project.uuid],
    queryFn: async () => {
      const paging = { page_size: MAX_PAGE_SIZE };
      const [roles, projectUsers, customerUsers, me] = await Promise.all([
        getAllPages((page) => rolesList({ query: { ...paging, page } })),
        getAllPages((page) =>
          projectsListUsersList({
            path: { uuid: project.uuid },
            query: { ...paging, page },
          }),
        ),
        getAllPages((page) =>
          customersListUsersList({
            path: { uuid: project.customer_uuid },
            query: { ...paging, page },
          }),
        ),
        usersMeRetrieve().then((response) => response.data),
      ]);
      return approvalRules({
        roles,
        people: [...projectUsers, ...customerUsers],
        me,
        project,
      });
    },
    staleTime: 5 * 60_000,
  });

/** This month's cost of a project, the same figure on every page. */
export const useMonthCost = (
  project: Pick<Project, 'uuid' | 'billing_price_estimate'>,
) => {
  const now = new Date();
  const items = useProjectInvoiceItems(
    project.uuid,
    now.getFullYear(),
    now.getMonth() + 1,
  );
  const total = items.data?.reduce(
    (sum, item) => sum + (Number(item.price) || 0),
    0,
  );
  return {
    isLoading: items.isLoading,
    ...monthCost(
      total,
      (items.data?.length ?? 0) > 0,
      project.billing_price_estimate,
    ),
  };
};

/**
 * Whether the current user can see an order at all. A role without
 * ORDER.LIST (a project member, in the demo) cannot, not even an order they
 * placed, so no action on it can work for them.
 */
export const useCanSeeOrder = (orderUuid?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'can-see-order', orderUuid],
    queryFn: async () => {
      try {
        await marketplaceOrdersRetrieve({ path: { uuid: orderUuid } });
        return true;
      } catch {
        return false;
      }
    },
    enabled: !!orderUuid,
    retry: false,
  });

/**
 * Every VM of a project, in one list the page searches and filters itself.
 * A project holds tens of VMs, not thousands. While any of them is between
 * states it is fetched again every 5 s, so the list follows Stop and Start.
 */
/**
 * What the VM list, its row menu and the access dialog read. The full
 * instance is expensive to serialise: 19 VMs took 7 s whole and 0.6 s with
 * only these fields on the demo stack.
 */
const VM_LIST_FIELDS: (keyof OpenStackInstance)[] = [
  'uuid',
  'name',
  'state',
  'runtime_state',
  'action',
  'error_message',
  'image_name',
  'cores',
  'ram',
  'disk',
  'flavor_name',
  'external_ips',
  'internal_ips',
  'key_name',
  'tenant_uuid',
  'project_uuid',
  'marketplace_resource_uuid',
];

export const useProjectVms = (projectUuid: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'project-vms', projectUuid],
    queryFn: () =>
      getAllPages((page) =>
        openstackInstancesList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            project_uuid: projectUuid,
            field: VM_LIST_FIELDS,
          },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.some(isTransitional) ? 5_000 : false,
  });

/* ── An organisation's infrastructure, across its projects ────────────── */

/** The organisation's compute quotas, in every one of its projects. */
export const useOrganizationTenants = (customerUuid: string) => {
  const { tenantOfferings } = useInfrastructureSettings();
  return useQuery({
    queryKey: [QUERY_KEY, 'org-tenants', customerUuid, tenantOfferings],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceResourcesList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            customer_uuid: customerUuid,
            offering_type: TENANT_TYPE,
            ...(tenantOfferings.length
              ? { offering_uuid: tenantOfferings }
              : {}),
            state: LIVE_STATES,
          },
        }),
      ),
  });
};

/** The project of each of the organisation's VMs: one entry per VM, so the
 * page can count them per project. Only that field, so a large fleet stays
 * cheap to read. */
export const useOrganizationVmProjects = (customerUuid: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'org-vm-projects', customerUuid],
    queryFn: async () =>
      (
        await getAllPages((page) =>
          openstackInstancesList({
            query: {
              page,
              page_size: MAX_PAGE_SIZE,
              customer_uuid: customerUuid,
              field: ['project_uuid'],
            },
          }),
        )
      ).map((vm) => vm.project_uuid),
  });

/** The organisation's Kubernetes clusters, in every one of its projects. */
export const useOrganizationClusters = (customerUuid: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'org-clusters', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        rancherClustersList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            customer_uuid: customerUuid,
          },
        }),
      ),
  });

/** This month's invoice items of the organisation, of every project. */
export const useOrganizationInvoiceItems = (customerUuid: string) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return useQuery({
    queryKey: [QUERY_KEY, 'org-invoice-items', customerUuid, year, month],
    queryFn: () =>
      getAllPages((page) =>
        invoiceItemsList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            customer_uuid: customerUuid,
            year,
            month,
          },
        }),
      ),
  });
};

/** The organisation's object storage, in every one of its projects: the
 * same resources `useObjectStorage` finds for one. */
export const useOrganizationObjectStorage = (customerUuid: string) => {
  const settings = useInfrastructureSettings();
  const { objectStorageOfferings } = settings;
  return useQuery({
    queryKey: [
      QUERY_KEY,
      'org-object-storage',
      customerUuid,
      objectStorageOfferings,
    ],
    queryFn: async () =>
      (
        await getAllPages((page) =>
          marketplaceResourcesList({
            query: {
              page,
              page_size: MAX_PAGE_SIZE,
              customer_uuid: customerUuid,
              ...(objectStorageOfferings.length
                ? { offering_uuid: objectStorageOfferings }
                : {}),
              state: LIVE_STATES,
            },
          }),
        )
      ).filter((resource) => isObjectStorage(resource, settings)),
    enabled: settings.showObjectStorage,
  });
};
