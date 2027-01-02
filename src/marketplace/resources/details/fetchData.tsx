import {
  marketplaceProviderResourcesDetailsRetrieve,
  marketplaceProviderResourcesOfferingRetrieve,
  marketplaceResourcesDetailsRetrieve,
  marketplaceResourceMetricsList,
  Offering,
  Resource,
} from 'waldur-js-client';

import { OFFERING_TYPE_BOOKING } from '@/booking/constants';
import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import {
  MarketplaceFeatures,
  OpenstackFeatures,
  ProjectFeatures,
} from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { hasSupport } from '@/issues/hooks';
import {
  countEndDateChangeRequests,
  countLexisLinks,
  countRobotAccounts,
} from '@/marketplace/common/api';
import {
  findResourcePlan,
  resolvePlanComponents,
} from '@/marketplace/details/plan/effectiveComponents';
import { getHpcWorkspaceMode } from '@/marketplace/resources/details/hpc/queries';
import { isInferenceServiceEnabled } from '@/marketplace/resources/inference';
import { hasOptionSecrets } from '@/marketplace/resources/options/optionSecrets';
import { shouldShowLimitChangeRequestsTab } from '@/marketplace/resources/request-limits-change/utils';
import { retrieveResourceOffering } from '@/marketplace/resources/usage/utils';
import { PageBarTab } from '@/navigation/types';
import { INSTANCE_TYPE, TENANT_TYPE } from '@/openstack/constants';
import { MARKETPLACE_RANCHER } from '@/rancher/cluster/create/constants';
import { getTabs } from '@/resource/tabs/registry';
import { getResourceAccessEndpoints } from '@/resource/utils';

// Optional OpenStack services: the provider says whether the cloud has them,
// and the tab of one it does not have is left out.
const OPTIONAL_TENANT_TABS = {
  load_balancers: 'lbaas_enabled',
  dns_zones: 'dns_enabled',
} as const;

function isTenantTabEnabled(offering: Offering, key: string): boolean {
  const option = OPTIONAL_TENANT_TABS[key];
  return (
    !option ||
    Boolean((offering.plugin_options as Record<string, unknown>)?.[option])
  );
}

export const getResourceTabs = ({
  resource,
  offering,
  scope,
  lexisLinksCount,
  robotAccountsCount,
  metricsCount = 0,
  hpcWorkspace = false,
  hpcFirecrest = true,
  isStaff,
  isSupport,
  isRPOnly = false,
  canManageLimitRequests = false,
  canManageEndDateRequests = false,
  endDateChangeRequestsCount = 0,
  pendingLimitChangeRequestsCount = 0,
}: {
  resource: Resource;
  offering: Offering;
  scope;
  lexisLinksCount;
  robotAccountsCount;
  metricsCount?: number;
  hpcWorkspace?: boolean;
  /** The HPC workspace runs jobs and opens files through FirecREST. */
  hpcFirecrest?: boolean;
  isStaff: boolean;
  isSupport?: boolean;
  isRPOnly?: boolean;
  canManageLimitRequests?: boolean;
  canManageEndDateRequests?: boolean;
  endDateChangeRequestsCount?: number;
  pendingLimitChangeRequestsCount?: number;
}) => {
  const resourcePlan = findResourcePlan(offering.plans, resource.plan_uuid);
  // Generate tabs
  const tabs: PageBarTab<{
    resource: Resource;
    resourceScope;
    nestedScope?;
    scope;
    offering: Offering;
    refetch: () => void;
  }>[] = [];

  const endpoints = getResourceAccessEndpoints(resource, offering);
  if (offering.getting_started || endpoints.length > 0) {
    tabs.push({
      key: 'getting-started',
      title: translate('Getting started'),
      component: lazyComponent(() =>
        import('./GettingStartedCard').then((module) => ({
          default: module.GettingStartedCard,
        })),
      ),
    });
  }

  if (resource.offering_type === TENANT_TYPE && scope) {
    tabs.push({
      key: 'quotas',
      title: translate('Quotas'),
      component: lazyComponent(() =>
        import('./TenantMainComponent').then((module) => ({
          default: module.TenantMainComponent,
        })),
      ),
    });
  } else if (resource.offering_type === INSTANCE_TYPE && scope) {
    tabs.push({
      key: 'vm-details',
      title: translate('Details'),
      component: lazyComponent(() =>
        import('./openstack-instance/InstanceMainComponent').then((module) => ({
          default: module.InstanceMainComponent,
        })),
      ),
    });
  } else if (resource.offering_type === OFFERING_TYPE_BOOKING) {
    tabs.push({
      key: 'booking',
      title: translate('Booking'),
      component: lazyComponent(() =>
        import('./BookingMainComponent').then((module) => ({
          default: module.BookingMainComponent,
        })),
      ),
    });
  } else if ([MARKETPLACE_RANCHER].includes(resource.offering_type) && scope) {
    tabs.push({
      key: 'dashboard',
      title: translate('Dashboard'),
      component: lazyComponent(() =>
        import('@/rancher/cluster/dashboard/ClusterDashboard').then(
          (module) => ({
            default: module.ClusterDashboard,
          }),
        ),
      ),
    });
    if (resource.offering_type === MARKETPLACE_RANCHER) {
      tabs.push({
        key: 'security_groups',
        title: translate('Security groups'),
        component: lazyComponent(() =>
          import('@/rancher/cluster/ClusterSecurityGroupsList').then(
            (module) => ({
              default: module.ClusterSecurityGroupsList,
            }),
          ),
        ),
      });
    }
  }

  // A SLURM allocation, one top-level tab per view. The keys are what ?tab=
  // deep links (e.g. from the assistant) point at. Without FirecREST (a
  // cluster monitor only) the workspace is read-only: no files, and the
  // cluster's live state is FirecREST's.
  if (hpcWorkspace) {
    tabs.push({
      key: 'hpc-jobs',
      title: translate('Jobs'),
      component: lazyComponent(() =>
        import('./hpc/HpcJobsTab').then((module) => ({
          default: module.HpcJobsTab,
        })),
      ),
    });
    if (hpcFirecrest) {
      tabs.push({
        key: 'hpc-files',
        title: translate('Files'),
        component: lazyComponent(() =>
          import('./hpc/HpcFilesTab').then((module) => ({
            default: module.HpcFilesTab,
          })),
        ),
      });
    }
    tabs.push({
      key: 'hpc-insights',
      title: translate('Insights'),
      component: lazyComponent(() =>
        import('./hpc/HpcInsightsTab').then((module) => ({
          default: module.HpcInsightsTab,
        })),
      ),
    });
    if (hpcFirecrest) {
      tabs.push({
        key: 'hpc-cluster',
        title: translate('Cluster'),
        component: lazyComponent(() =>
          import('./hpc/HpcClusterTab').then((module) => ({
            default: module.HpcClusterTab,
          })),
        ),
      });
    }
    tabs.push({
      key: 'hpc-software',
      title: translate('Software'),
      component: lazyComponent(() =>
        import('./hpc/HpcSoftwareTab').then((module) => ({
          default: module.HpcSoftwareTab,
        })),
      ),
    });
  }

  if (isInferenceServiceEnabled(resource)) {
    tabs.push({
      key: 'inference',
      title: translate('Inference'),
      component: lazyComponent(() =>
        import('./inference/InferenceServiceView').then((module) => ({
          default: module.InferenceServiceView,
        })),
      ),
    });
  }

  const apiKeysTab = getApiKeysTab(resource, offering);
  if (apiKeysTab) {
    tabs.push(apiKeysTab);
  }

  // Browsing goes through one of the resource's API keys, so the tab sits next
  // to them, on offerings that turn the browser on. Consumer view only: the
  // provider side cannot reveal a consumer's keys.
  if (offering?.plugin_options?.enable_s3_browser) {
    tabs.push({
      key: 'buckets',
      title: translate('Buckets'),
      component: lazyComponent(() =>
        import('./s3-browser/S3BucketsTab').then((module) => ({
          default: module.S3BucketsTab,
        })),
      ),
    });
  }

  if (scope) {
    const resourceTabs = getTabs(scope.resource_type) as any[];
    if (resource.offering_type === TENANT_TYPE) {
      const filteredTabs = resourceTabs.map((tab) =>
        tab.key === 'networking'
          ? {
              ...tab,
              children: tab.children?.filter((child: any) =>
                isTenantTabEnabled(offering, child.key),
              ),
            }
          : tab,
      );
      tabs.push(...filteredTabs);
    } else {
      tabs.push(...resourceTabs);
    }
  }

  if (lexisLinksCount) {
    tabs.push({
      key: 'lexis-links',
      title: translate('LEXIS links'),
      component: lazyComponent(() =>
        import('../lexis/LexisLinkCard').then((module) => ({
          default: module.LexisLinkCard,
        })),
      ),
    });
  }

  if (robotAccountsCount) {
    tabs.push({
      key: 'robot-accounts',
      title: translate('Robot accounts'),
      component: lazyComponent(() =>
        import('@/marketplace/robot-accounts/RobotAccountCard').then(
          (module) => ({ default: module.RobotAccountCard }),
        ),
      ),
    });
  }

  if (resource.is_usage_based || resource.is_limit_based) {
    tabs.push({
      key: 'usage-history',
      title: translate('Usage'),
      component: lazyComponent(() =>
        import('./ResourceUsageTab').then((module) => ({
          default: module.ResourceUsageTab,
        })),
      ),
    });
  }

  // Only where the resource's offering has adopted custom metrics.
  if (metricsCount) {
    tabs.push({
      key: 'metrics',
      title: translate('Metrics'),
      component: lazyComponent(() =>
        import('@/project/metrics/ResourceMetricsTab').then((module) => ({
          default: module.ResourceMetricsTab,
        })),
      ),
    });
  }

  // Also for the secrets of order options alone.
  if (offering.resource_options?.order?.length || hasOptionSecrets(resource)) {
    tabs.push({
      key: 'resource-options',
      title: translate('Options'),
      component: lazyComponent(() =>
        import('../options/ResourceOptionsCard').then((module) => ({
          default: module.ResourceOptionsCard,
        })),
      ),
    });
  }

  if ((offering.plugin_options as any)?.enable_resource_projects) {
    tabs.push({
      key: 'team',
      title: translate('Team'),
      component: lazyComponent(() =>
        import('@/marketplace/resources/users/ResourceTeamTab').then(
          (module) => ({
            default: module.ResourceTeamTab,
          }),
        ),
      ),
    });
    tabs.push({
      key: 'resource-projects',
      title: translate('Resource projects'),
      component: lazyComponent(() =>
        import('@/marketplace/resources/projects/ResourceProjectsList').then(
          (module) => ({
            default: module.ResourceProjectsList,
          }),
        ),
      ),
    });
  }

  if ((offering.plugin_options as any)?.enable_resource_access_subnets) {
    tabs.push({
      key: 'access-subnets',
      title: translate('Access subnets'),
      component: lazyComponent(() =>
        import('@/marketplace/resources/access-subnets/ResourceAccessSubnetsCard').then(
          (module) => ({
            default: module.ResourceAccessSubnetsCard,
          }),
        ),
      ),
    });
  }

  if (
    !isFeatureVisible(MarketplaceFeatures.conceal_resource_metadata) ||
    isStaff
  ) {
    tabs.push({
      key: 'metadata',
      title: translate('Resource metadata'),
      children: [
        {
          key: 'resource-details',
          title: translate('Resource details'),
          component: lazyComponent(() =>
            import('./ResourceMetadataCard').then((module) => ({
              default: module.ResourceMetadataCard,
            })),
          ),
        },
        ...(!isFeatureVisible(
          MarketplaceFeatures.conceal_audit_log_from_end_users,
        ) ||
        isStaff ||
        isSupport
          ? [
              {
                key: 'activity',
                title: translate('Audit logs'),
                component: lazyComponent(() =>
                  import('./ActivityCard').then((module) => ({
                    default: module.ActivityCard,
                  })),
                ),
              },
            ]
          : []),
        {
          key: 'order-history',
          title: translate('Order history'),
          component: lazyComponent(() =>
            import('@/marketplace/orders/list/ResourceOrders').then(
              (module) => ({
                default: module.ResourceOrders,
              }),
            ),
          ),
        },
      ],
    });
  }

  if (
    resource.offering_type === TENANT_TYPE &&
    scope &&
    isFeatureVisible(OpenstackFeatures.show_migrations)
  ) {
    tabs.push({
      key: 'replications',
      title: translate('Replications'),
      component: lazyComponent(() =>
        import('@/openstack/openstack-tenant/TenantMigrationsList').then(
          (module) => ({ default: module.TenantMigrationsList }),
        ),
      ),
    });
  }
  if (resource.offering_type === MARKETPLACE_RANCHER) {
    tabs.push({
      key: 'longhorn',
      title: translate('Longhorn'),
      component: lazyComponent(() =>
        import('@/rancher/cluster/ClusterLonghornTab').then((module) => ({
          default: module.ClusterLonghornTab,
        })),
      ),
    });
  }
  if (resource.report?.length > 0) {
    tabs.push({
      key: 'report',
      title: translate('Report'),
      component: lazyComponent(() =>
        import('./ShowReportCard').then((module) => ({
          default: module.ShowReportCard,
        })),
      ),
    });
  }

  const showIssues = hasSupport();
  if (showIssues) {
    tabs.push({
      key: 'support',
      title: translate('Support'),
      component: lazyComponent(() =>
        import('./ResourceIssuesCard').then((module) => ({
          default: module.ResourceIssuesCard,
        })),
      ),
    });
  }

  // Requests a consumer raises for someone to approve. Limits and end dates are
  // separate endpoints with separate permissions, so each is gated on its own
  // and they are grouped only when both are actually available — a dropdown
  // holding a single entry is worse than a plain tab, and one of the two is the
  // common case.
  const changeRequestTabs = [];

  // Show only when a limit change is actually feasible for this resource,
  // mirroring the conditions under which ChangeLimitsAction is usable:
  // editable limit components and an associated plan. This hides the tab on
  // child resources (e.g. OpenStack instances/volumes) that merely inherit the
  // parent offering's limit components but have no plan of their own.
  // Limit change requests are an opt-in offering feature; once an offering
  // opts out, the tab stays only while requests are pending, so approvers can
  // still reject them.
  if (
    shouldShowLimitChangeRequestsTab({
      canManage: canManageLimitRequests,
      offering,
      plan: resourcePlan,
      hasPlan: Boolean(resource.plan_uuid),
      pendingCount: pendingLimitChangeRequestsCount,
    })
  ) {
    changeRequestTabs.push({
      key: 'limit-change-requests',
      groupedTitle: translate('Limits'),
      title: translate('Limit change requests'),
      component: lazyComponent(() =>
        import('@/marketplace/resources/request-limits-change/ResourceLimitChangeRequests').then(
          (module) => ({
            default: module.ResourceLimitChangeRequests,
          }),
        ),
      ),
    });
  }

  // Only offerings that accept end date change requests have anything to show
  // here, and only whoever may decide one sees the tab.
  if (
    (canManageEndDateRequests || endDateChangeRequestsCount > 0) &&
    offering?.plugin_options?.enable_resource_end_date_change_requests &&
    !offering?.components?.some((component) => component.is_prepaid)
  ) {
    changeRequestTabs.push({
      key: 'end-date-change-requests',
      groupedTitle: translate('End date'),
      title: translate('End date change requests'),
      component: lazyComponent(() =>
        import('@/marketplace/resources/request-end-date-change/ResourceEndDateChangeRequests').then(
          (module) => ({
            default: module.ResourceEndDateChangeRequests,
          }),
        ),
      ),
    });
  }

  if (changeRequestTabs.length === 1) {
    const [{ groupedTitle: _groupedTitle, ...tab }] = changeRequestTabs;
    tabs.push(tab);
  } else if (changeRequestTabs.length > 1) {
    tabs.push({
      key: 'change-requests',
      title: translate('Change requests'),
      // Child keys are unchanged, so existing ?tab= deep links keep working.
      defaultKey: changeRequestTabs[0].key,
      children: changeRequestTabs.map(({ groupedTitle, ...tab }) => ({
        ...tab,
        title: groupedTitle,
      })),
    });
  }

  if (isRPOnly) {
    // ResourceProject-only viewers get a minimal subset: a way to land on the
    // page (Getting started), navigate to "their" sub-project, and reach
    // support. Everything else (quotas, usage, metadata, team, invitations,
    // resource-type-specific dashboards) is hidden.
    const RP_ONLY_TAB_KEYS = new Set([
      'getting-started',
      'resource-projects',
      'support',
    ]);
    return tabs.filter((tab) => RP_ONLY_TAB_KEYS.has(tab.key));
  }

  return tabs;
};

export const fetchData = async (resource: Resource) => {
  let scope;
  if (resource.scope) {
    try {
      scope = (
        await marketplaceResourcesDetailsRetrieve({
          path: { uuid: resource.uuid },
        })
      ).data;
    } catch (error) {
      // A call manager reading what their call allocated is refused the
      // backend details; the page renders without them.
      if (error?.response?.status !== 404) {
        throw error;
      }
    }
  }

  const offering = await retrieveResourceOffering(
    resource.uuid,
    resource.offering_uuid,
  );
  // Billing fields are resolved for the resource's plan: under a usage plan
  // the builtin components read as usage-based.
  const components = resolvePlanComponents(
    offering.components,
    findResourcePlan(offering.plans, resource.plan_uuid),
  );

  let lexisLinksCount = 0;
  if (isFeatureVisible(MarketplaceFeatures.lexis_links)) {
    lexisLinksCount = await countLexisLinks({
      resource_uuid: resource.uuid,
    });
  }
  const robotAccountsCount = await countRobotAccounts({
    resource: resource.url,
  });
  let metricsCount = 0;
  if (isFeatureVisible(ProjectFeatures.show_custom_metrics)) {
    metricsCount = await marketplaceResourceMetricsList({
      query: { resource_uuid: resource.uuid },
    })
      .then((response) => response.data.length)
      // A failed probe only hides the tab; it must not break the page.
      .catch(() => 0);
  }

  const hpcMode = await getHpcWorkspaceMode(
    resource.uuid,
    offering.plugin_options,
  );

  // The requester is not an approver, so the tab is otherwise invisible to
  // them and they cannot tell what became of what they asked for. The list
  // endpoint already scopes rows to own-or-decidable, so counting without a
  // created_by filter answers "is there anything here for me?" for both.
  let endDateChangeRequestsCount = 0;
  if (offering?.plugin_options?.enable_resource_end_date_change_requests) {
    endDateChangeRequestsCount = await countEndDateChangeRequests({
      resource_uuid: resource.uuid,
    });
  }

  return {
    scope,
    components,
    offering,
    lexisLinksCount,
    robotAccountsCount,
    metricsCount,
    hpcWorkspace: Boolean(hpcMode),
    hpcFirecrest: Boolean(hpcMode?.firecrest),
    hpcMode,
    endDateChangeRequestsCount,
  };
};

/**
 * The API keys tab. Any backend that reports API keys gets it, unless the
 * offering hides it. Under key management a resource starts with no keys, and
 * the tab is where the first one is requested.
 */
const getApiKeysTab = (
  resource: Resource,
  offering?: Pick<Offering, 'plugin_options'>,
): PageBarTab | undefined => {
  if (
    !(
      resource.has_api_keys ||
      offering?.plugin_options?.enable_api_key_provisioning
    ) ||
    offering?.plugin_options?.hide_api_keys_tab
  ) {
    return undefined;
  }
  return {
    key: 'api-keys',
    title: translate('API keys'),
    component: lazyComponent(() =>
      import('./api-keys/ResourceApiKeysTab').then((module) => ({
        default: module.ResourceApiKeysTab,
      })),
    ),
  };
};

/**
 * Tabs of the resource page opened from the provider workspace. Most consumer
 * tabs read the resource through the consumer endpoints, which answer a
 * provider-side user with 404, so only the tabs that need nothing beyond the
 * provider's own view of the resource are offered.
 */
export const getProviderResourceTabs = ({
  resource,
  offering,
}: {
  resource: Resource;
  offering?: Pick<Offering, 'plugin_options'>;
}) => {
  const tabs: PageBarTab[] = [
    {
      key: 'resource-details',
      title: translate('Resource details'),
      component: lazyComponent(() =>
        import('./ResourceMetadataCard').then((module) => ({
          default: module.ResourceMetadataCard,
        })),
      ),
    },
    {
      key: 'order-history',
      title: translate('Order history'),
      component: lazyComponent(() =>
        import('@/marketplace/orders/list/ResourceOrders').then((module) => ({
          default: module.ResourceOrders,
        })),
      ),
    },
  ];
  if (resource.report?.length > 0) {
    tabs.push({
      key: 'report',
      title: translate('Report'),
      component: lazyComponent(() =>
        import('./ShowReportCard').then((module) => ({
          default: module.ShowReportCard,
        })),
      ),
    });
  }
  // The keys list reads through endpoints that admit the provider side. Reveal
  // and the commands stay with the consumer: the card offers them only to
  // members of the resource's project or organization.
  const apiKeysTab = getApiKeysTab(resource, offering);
  if (apiKeysTab) {
    tabs.push(apiKeysTab);
  }
  // Usage rows are readable by the offering's organization and its offering
  // managers, so the provider follows what its agent reported here.
  if (resource.is_usage_based || resource.is_limit_based) {
    tabs.push({
      key: 'usage-history',
      title: translate('Usage'),
      component: lazyComponent(() =>
        import('./ResourceUsageTab').then((module) => ({
          default: module.ProviderResourceUsageTab,
        })),
      ),
    });
  }
  // The provider sets the secrets its offering asks it for, and reads those
  // the customer entered, through the provider endpoints.
  if (hasOptionSecrets(resource)) {
    tabs.push({
      key: 'secrets',
      title: translate('Secrets'),
      component: lazyComponent(() =>
        import('../options/OptionSecretsCard').then((module) => ({
          default: module.ProviderOptionSecretsTab,
        })),
      ),
    });
  }
  return tabs;
};

/** Loads the page data through the provider endpoints only. */
export const fetchProviderData = async (resource: Resource) => {
  let scope;
  if (resource.scope) {
    scope = (
      await marketplaceProviderResourcesDetailsRetrieve({
        path: { uuid: resource.uuid },
      })
    ).data;
  }
  const offering = await marketplaceProviderResourcesOfferingRetrieve({
    path: { uuid: resource.uuid },
  }).then((response) => response.data);
  const components = resolvePlanComponents(
    offering.components,
    findResourcePlan(offering.plans, resource.plan_uuid),
  );
  return { scope, components, offering };
};
