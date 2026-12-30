import { GaugeIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Project, Resource } from 'waldur-js-client';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import { Column, SimpleTable } from 'waldur-table';
import { NoResult, StatCardGrid, TextLink } from 'waldur-ui';

import { useFormatMoney } from '../format';
import {
  useOrganizationClusters,
  useOrganizationInvoiceItems,
  useOrganizationObjectStorage,
  useOrganizationTenants,
  useOrganizationVmProjects,
} from '../queries';
import { sectionHref } from '../router';

import { QuotaStateBadge, QuotaUsage } from './OverviewPage';

const DASH = '—';

/** How many of `values` are `key`, for every key. */
const countBy = (values: (string | undefined)[]) =>
  values.reduce<Record<string, number>>((counts, value) => {
    if (value) counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});

interface ProjectRow {
  uuid: string;
  project: Project;
  vms?: number;
  quotas: number;
  clusters: number;
  storage: number;
  cost?: number;
}

/**
 * The organisation's infrastructure in one place: every project's compute
 * quotas, VMs, clusters and this month's cost, above the projects themselves.
 * Each figure is read across the organisation at once, not project by
 * project.
 */
export const OrganizationOverviewPage = ({
  organization,
  projects,
}: {
  organization: { uuid: string; name: string };
  /** The organisation's projects the user is in. */
  projects: Project[];
}) => {
  const formatMoney = useFormatMoney();
  const tenants = useOrganizationTenants(organization.uuid);
  const vmProjects = useOrganizationVmProjects(organization.uuid);
  const clusters = useOrganizationClusters(organization.uuid);
  const storage = useOrganizationObjectStorage(organization.uuid);
  const items = useOrganizationInvoiceItems(organization.uuid);

  const vmsPerProject = countBy(vmProjects.data ?? []);
  const quotasPerProject = countBy(
    (tenants.data ?? []).map((tenant) => tenant.project_uuid),
  );
  const clustersPerProject = countBy(
    (clusters.data ?? []).map((cluster) => cluster.project_uuid),
  );
  const storagePerProject = countBy(
    (storage.data ?? []).map((resource) => resource.project_uuid),
  );
  const costPerProject = (items.data ?? []).reduce<Record<string, number>>(
    (costs, item) => {
      if (item.project_uuid) {
        costs[item.project_uuid] =
          (costs[item.project_uuid] ?? 0) + (Number(item.price) || 0);
      }
      return costs;
    },
    {},
  );
  const totalCost = items.data?.reduce(
    (sum, item) => sum + (Number(item.price) || 0),
    0,
  );

  const rows: ProjectRow[] = projects.map((project) => ({
    uuid: project.uuid,
    project,
    vms: vmProjects.data ? (vmsPerProject[project.uuid] ?? 0) : undefined,
    quotas: quotasPerProject[project.uuid] ?? 0,
    clusters: clustersPerProject[project.uuid] ?? 0,
    storage: storagePerProject[project.uuid] ?? 0,
    cost: items.data ? (costPerProject[project.uuid] ?? 0) : undefined,
  }));

  // As the project's own overview lists its platform: a row per quota.
  const quotaColumns: Column<Resource>[] = [
    {
      title: translate('Project'),
      className: 'whitespace-nowrap',
      render: ({ row }) => (
        <TextLink to={sectionHref(row.project_uuid, 'overview')}>
          {row.project_name}
        </TextLink>
      ),
    },
    {
      title: translate('Name'),
      className: 'whitespace-nowrap',
      render: ({ row }) => row.name,
    },
    {
      title: translate('State'),
      render: ({ row }) => <QuotaStateBadge tenant={row} />,
    },
    {
      title: translate('Usage'),
      render: ({ row }) => <QuotaUsage tenant={row} />,
    },
  ];

  const columns: Column<ProjectRow>[] = [
    {
      title: translate('Project'),
      render: ({ row }) => (
        <TextLink to={sectionHref(row.project.uuid, 'overview')}>
          {row.project.name}
        </TextLink>
      ),
    },
    {
      title: translate('Virtual machines'),
      render: ({ row }) => <>{row.vms ?? DASH}</>,
    },
    {
      title: translate('Compute quotas'),
      render: ({ row }) => <>{row.quotas || translate('Not ordered')}</>,
    },
    {
      title: translate('Kubernetes'),
      render: ({ row }) => <>{row.clusters || translate('Not ordered')}</>,
    },
    {
      title: translate('Object storage'),
      render: ({ row }) => <>{row.storage || translate('Not ordered')}</>,
    },
    {
      title: translate('Cost this month so far'),
      render: ({ row }) => (
        <>{row.cost === undefined ? DASH : (formatMoney(row.cost) ?? DASH)}</>
      ),
    },
  ];

  return (
    <Page>
      <PageHeader
        title={translate('Infrastructure overview')}
        description={translate(
          'Everything preordered for the projects of {organization}, and what runs on it.',
          { organization: organization.name },
        )}
      />

      <StatCardGrid
        spaceless
        stats={[
          { label: translate('Projects'), value: projects.length },
          {
            label: translate('Virtual machines'),
            value: vmProjects.data ? vmProjects.data.length : DASH,
          },
          {
            label: translate('Compute quotas'),
            value: tenants.data ? tenants.data.length : DASH,
          },
          {
            label: translate('Object storage'),
            value: storage.data ? storage.data.length : DASH,
          },
          {
            label: translate('Cost this month so far'),
            value:
              totalCost === undefined ? DASH : (formatMoney(totalCost) ?? DASH),
          },
        ]}
      />

      <QueryState
        query={tenants}
        errorTitle={translate('Could not load the compute quotas')}
        isEmpty={!tenants.data?.length}
        empty={
          <SectionCard title={translate('Compute quotas')}>
            <NoResult
              icon={<GaugeIcon weight="bold" size={24} />}
              title={translate('No compute quota yet')}
              message={translate(
                'No project of this organization has a compute quota yet. Ask your service provider to add one.',
              )}
              noAction
            />
          </SectionCard>
        }
      >
        {() => (
          <SectionCard title={translate('Compute quotas')}>
            <SimpleTable rows={tenants.data} columns={quotaColumns} />
          </SectionCard>
        )}
      </QueryState>

      <SectionCard title={translate('Projects')}>
        <SimpleTable rows={rows} columns={columns} />
      </SectionCard>
    </Page>
  );
};
