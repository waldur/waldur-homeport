import { PlusIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { fetchResultCount } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import { openstackInstancesCount, Project, Resource } from 'waldur-js-client';
import { Page, UsageInline } from 'waldur-layout';
import {
  Badge,
  BaseButton,
  LoadingSpinner,
  StatCardGrid,
  StatCardBadge,
} from 'waldur-ui';

import { costFooter, ProjectPageHeader } from '../components';
import { formatGb, useFormatMoney } from '../format';
import {
  QUERY_KEY,
  useClusters,
  useMonthCost,
  useObjectStorage,
  useTenants,
} from '../queries';
import { resourceState, worstState } from '../resourceState';
import { navigate, newVmHref, sectionHref } from '../router';

const DASH = '—';

/** A compute quota's state, as its badge. */
export const QuotaStateBadge = ({ tenant }: { tenant: Resource }) =>
  tenant.state === 'Erred' ? (
    <Badge variant="danger" shape="pill">
      {translate('Needs attention')}
    </Badge>
  ) : (
    <Badge variant="success" shape="pill">
      {translate('Active')}
    </Badge>
  );

/**
 * What a compute quota uses of its limits, on one line: the portal's inline
 * meter (propVal.meter) per limit, as its limit-based resources table shows
 * a resource's quota. A limit the quota does not set is left out.
 */
export const QuotaUsage = ({ tenant }: { tenant: Resource }) => {
  const limits = (tenant.limits ?? {}) as Record<string, number>;
  // What the tenant uses now; limit_usage is a different, billed measure.
  const usage = (tenant.current_usages ?? {}) as Record<string, number>;
  const meters = [
    { key: 'cores', label: translate('vCPU') },
    { key: 'ram', label: translate('RAM'), format: formatGb },
    { key: 'storage', label: translate('Storage'), format: formatGb },
  ].filter(({ key }) => limits[key] != null && limits[key] >= 0);
  return meters.length ? (
    <div className="flex items-center gap-4">
      {meters.map(({ key, label, format }) => (
        <div key={key} className="flex items-center gap-2">
          <span className="text-tertiary">{label}</span>
          <UsageInline
            used={usage[key] ?? 0}
            limit={limits[key]}
            format={format}
            label={label}
          />
        </div>
      ))}
    </div>
  ) : (
    <>{DASH}</>
  );
};

/** Every compute quota's limit and use of one resource, added up. */
const quotaTotal = (tenants: Resource[], key: string) =>
  tenants.reduce(
    (total, tenant) => {
      const limit = (tenant.limits as Record<string, number>)?.[key];
      // What the tenant uses now; limit_usage is a different, billed measure.
      const used = (tenant.current_usages as Record<string, number>)?.[key];
      return limit == null || limit < 0
        ? total
        : { limit: total.limit + limit, used: total.used + (used ?? 0) };
    },
    { limit: 0, used: 0 },
  );

export const OverviewPage = ({ project }: { project: Project }) => {
  const tenants = useTenants(project.uuid);
  const clusters = useClusters(project.uuid);
  const storage = useObjectStorage(project.uuid);
  const formatMoney = useFormatMoney();
  const vmCount = useQuery({
    queryKey: [QUERY_KEY, 'vm-count', project.uuid],
    queryFn: async () =>
      fetchResultCount(
        (await openstackInstancesCount({
          query: { project_uuid: project.uuid },
        })) as never,
      ),
  });
  const hasCompute = (tenants.data ?? []).length > 0;
  const cost = useMonthCost(project);

  const quota = (
    key: string,
    label: string,
    /** What divides an amount into the unit the label names (MB to GB). */
    scale = 1,
  ) => {
    const { used, limit } = quotaTotal(tenants.data ?? [], key);
    const percent = limit ? Math.round((used / limit) * 100) : 0;
    return {
      label,
      // The unit in the label, as StatCard's guide allows, so the figure
      // and the badge share one row: "RAM in use, GB" over "104 / 128".
      value: limit
        ? `${Math.round(used / scale)} / ${Math.round(limit / scale)}`
        : DASH,
      // The quota's state as the badge, its share as the caption.
      // Near the limit is a state, said in words on the badge (amber past
      // 75%, red past 90%, as the portal's meters), never a coloured figure.
      badge: limit ? (
        <StatCardBadge
          variant={
            quotaErred || percent > 90
              ? 'danger'
              : percent > 75
                ? 'warning'
                : 'success'
          }
        >
          {quotaErred
            ? translate('Needs attention')
            : percent > 90
              ? translate('Almost full')
              : percent > 75
                ? translate('Running low')
                : translate('Active')}
        </StatCardBadge>
      ) : undefined,
      footer: !limit
        ? notOrdered
        : translate('{percent}% of {name}', { percent, name: quotaNames }),
    };
  };
  // Which quotas and clusters the tiles add up, by name, and whether one
  // of them needs a look: the state each one's card showed.
  const quotaNames = (tenants.data ?? [])
    .map((tenant) => tenant.name)
    .join(', ');
  const quotaErred = (tenants.data ?? []).some(
    (tenant) => tenant.state === 'Erred',
  );
  const clusterList = clusters.data ?? [];
  const notReady = clusterList.filter((cluster) => cluster.state !== 'OK');
  const storageState = resourceState(worstState(storage.data ?? []));
  const notOrdered = (
    <span className="font-normal text-quaternary">
      {translate(
        'Not ordered for this project. Ask your service provider to add it.',
      )}
    </span>
  );

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={project.name}
        description={translate(
          'The platform below is preordered for this project. Create virtual machines on it at any time; the platform is billed by what it reserves, not by each VM.',
        )}
        actions={
          // The page's main action, where every page puts its own: the same
          // button as the VM list's, and like it only where a VM can run;
          // the compute quota card below says when the project has none.
          hasCompute ? (
            <BaseButton
              variant="primary"
              iconNode={<PlusIcon weight="bold" />}
              label={translate('New virtual machine')}
              size="lg"
              onClick={() => navigate(newVmHref(project.uuid))}
            />
          ) : null
        }
      />

      <StatCardGrid
        spaceless
        stats={[
          {
            label: translate('Virtual machines'),
            value: Number.isNaN(vmCount.data) ? DASH : (vmCount.data ?? DASH),
          },
          {
            label: translate('Kubernetes nodes'),
            value: clusterList.length
              ? clusterList.reduce(
                  (total, cluster) => total + (cluster.nodes?.length ?? 0),
                  0,
                )
              : DASH,
            badge: clusterList.length ? (
              <StatCardBadge variant={notReady.length ? 'warning' : 'success'}>
                {notReady.length ? translate('Not ready') : translate('Active')}
              </StatCardBadge>
            ) : undefined,
            footer: !clusterList.length
              ? clusters.isLoading
                ? undefined
                : notOrdered
              : clusterList
                  .map((cluster) =>
                    [cluster.name, cluster.kubernetes_version]
                      .filter(Boolean)
                      .join(' · '),
                  )
                  .join(', '),
            action: clusterList.length ? (
              <BaseButton
                variant="text-primary"
                size="sm"
                label={translate('Namespaces and access')}
                onClick={() => navigate(sectionHref(project.uuid, 'k8s'))}
              />
            ) : undefined,
          },
          {
            label: translate('Object storages'),
            value: storage.data?.length || DASH,
            badge: storage.data?.length ? (
              <StatCardBadge variant={storageState[1]}>
                {storageState[0]}
              </StatCardBadge>
            ) : undefined,
            footer: !storage.data?.length
              ? storage.isLoading
                ? undefined
                : notOrdered
              : translate('Reachable with any S3 client'),
            action: storage.data?.length ? (
              <BaseButton
                variant="text-primary"
                size="sm"
                label={translate('Buckets and files')}
                onClick={() => navigate(sectionHref(project.uuid, 'storage'))}
              />
            ) : undefined,
          },
          {
            label: translate('Cost this month so far'),
            value: cost.isLoading ? DASH : (formatMoney(cost.soFar) ?? DASH),
            footer: costFooter(cost, formatMoney),
            action: (
              <BaseButton
                variant="text-primary"
                size="sm"
                label={translate('Details')}
                onClick={() => navigate(sectionHref(project.uuid, 'usage'))}
              />
            ),
          },
        ]}
      />

      {tenants.isLoading || clusters.isLoading || storage.isLoading ? (
        <LoadingSpinner />
      ) : (
        // The compute quota the VMs run on: what of each limit they use.
        <StatCardGrid
          spaceless
          stats={[
            quota('cores', translate('vCPU in use')),
            quota('ram', translate('RAM in use, GB'), 1024),
            quota('storage', translate('Storage in use, GB'), 1024),
          ]}
        />
      )}
    </Page>
  );
};
