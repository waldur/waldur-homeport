import { CubeIcon, HardDriveIcon, PlusIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { fetchResultCount } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  openstackInstancesCount,
  Project,
  RancherCluster,
  Resource,
} from 'waldur-js-client';
import {
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingSpinner,
  Progress,
  StatCardGrid,
} from 'waldur-ui';

import { costFooter, PageHeader } from '../components';
import { formatGb, useFormatMoney } from '../format';
import { QUERY_KEY, useClusters, useMonthCost, useTenants } from '../queries';
import { navigate, newVmHref, sectionHref } from '../router';

const DASH = '—';

/** One quota row: "12 of 40 vCPU" with a bar. */
const QuotaRow = ({
  label,
  used,
  limit,
  format = (value: number) => String(value),
}: {
  label: string;
  used?: number;
  limit?: number;
  format?: (value: number) => string;
}) => {
  if (limit == null || limit < 0) {
    return null;
  }
  const usage = used ?? 0;
  const share = limit > 0 ? Math.min(100, (usage / limit) * 100) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-sm">
        <span className="text-secondary">{label}</span>
        <span className="text-tertiary">
          {translate('{used} of {limit}', {
            used: format(usage),
            limit: format(limit),
          })}
        </span>
      </div>
      <Progress
        value={share}
        size="sm"
        variant={share >= 90 ? 'danger' : share >= 75 ? 'warning' : undefined}
        label={label}
      />
    </div>
  );
};

/** A compute quota: one OpenStack tenant preordered for the project. */
const ComputeQuotaCard = ({ tenant }: { tenant: Resource }) => {
  const limits = (tenant.limits ?? {}) as Record<string, number>;
  // What the tenant uses now; limit_usage is a different, billed measure.
  const usage = (tenant.current_usages ?? {}) as Record<string, number>;
  const healthy = tenant.state !== 'Erred';
  return (
    <Card>
      <CardHeader className="flex-nowrap gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-brand-subtle text-brand">
            <HardDriveIcon size={20} weight="bold" />
          </span>
          <div>
            <CardTitle>{translate('Compute quota')}</CardTitle>
            <p className="text-sm text-tertiary">{tenant.name}</p>
          </div>
        </div>
        <Badge
          variant={healthy ? 'success' : 'danger'}
          shape="pill"
          hasBullet
          className="shrink-0 whitespace-nowrap"
        >
          {healthy ? translate('Active') : translate('Needs attention')}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <QuotaRow
          label={translate('vCPU')}
          used={usage.cores}
          limit={limits.cores}
        />
        <QuotaRow
          label={translate('RAM')}
          used={usage.ram}
          limit={limits.ram}
          format={formatGb}
        />
        <QuotaRow
          label={translate('Storage')}
          used={usage.storage}
          limit={limits.storage}
          format={formatGb}
        />
      </CardContent>
    </Card>
  );
};

/** A platform service the project does not have. */
const NotOrderedCard = ({
  icon,
  title,
  message,
}: {
  icon: ReactNode;
  title: string;
  message: string;
}) => (
  <Card>
    <CardHeader className="flex-nowrap gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-tertiary">
          {icon}
        </span>
        <CardTitle>{title}</CardTitle>
      </div>
      <Badge
        variant="neutral"
        shape="pill"
        className="shrink-0 whitespace-nowrap"
      >
        {translate('Not ordered')}
      </Badge>
    </CardHeader>
    <CardContent>
      <p className="text-sm text-tertiary">{message}</p>
    </CardContent>
  </Card>
);

/** A preordered Kubernetes cluster: its version, nodes and API endpoint. */
const ClusterCard = ({
  cluster,
  onOpen,
}: {
  cluster: RancherCluster;
  onOpen: () => void;
}) => {
  const healthy = cluster.state === 'OK';
  return (
    <Card>
      <CardHeader className="flex-nowrap gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-brand-subtle text-brand">
            <CubeIcon size={20} weight="bold" />
          </span>
          <div>
            <CardTitle>{translate('Kubernetes cluster')}</CardTitle>
            <p className="text-sm text-tertiary">{cluster.name}</p>
          </div>
        </div>
        <Badge
          variant={healthy ? 'success' : 'warning'}
          shape="pill"
          hasBullet
          className="shrink-0 whitespace-nowrap"
        >
          {healthy ? translate('Active') : translate('Not ready')}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-secondary">
          {[
            translate('{count} nodes', { count: cluster.nodes?.length ?? 0 }),
            cluster.kubernetes_version
              ? translate('Kubernetes {version}', {
                  version: cluster.kubernetes_version,
                })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <BaseButton
          className="self-start"
          variant="tertiary"
          size="sm"
          label={translate('Namespaces and access')}
          onClick={onOpen}
        />
      </CardContent>
    </Card>
  );
};

export const OverviewPage = ({ project }: { project: Project }) => {
  const tenants = useTenants(project.uuid);
  const clusters = useClusters(project.uuid);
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

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <PageHeader
        project={project}
        title={project.name}
        description={translate(
          'The platform below is preordered for this project. Create virtual machines on it at any time; the platform is billed by what it reserves, not by each VM.',
        )}
      />

      <StatCardGrid
        spaceless
        stats={[
          {
            label: translate('Virtual machines'),
            value: Number.isNaN(vmCount.data) ? DASH : (vmCount.data ?? DASH),
          },
          {
            label: translate('Cost this month so far'),
            value: cost.isLoading ? DASH : (formatMoney(cost.soFar) ?? DASH),
            footer: costFooter(cost, formatMoney),
            link: {
              to: sectionHref(project.uuid, 'usage'),
              label: translate('Details'),
            },
          },
        ]}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          {translate('Preordered platform')}
        </h2>
        {tenants.isLoading || clusters.isLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {hasCompute ? (
              tenants.data.map((tenant) => (
                <ComputeQuotaCard key={tenant.uuid} tenant={tenant} />
              ))
            ) : (
              <NotOrderedCard
                icon={<HardDriveIcon size={20} weight="bold" />}
                title={translate('Compute quota')}
                message={translate(
                  'Not ordered for this project. Ask your service provider to add it.',
                )}
              />
            )}
            {clusters.data?.length ? (
              clusters.data.map((cluster) => (
                <ClusterCard
                  key={cluster.uuid}
                  cluster={cluster}
                  onOpen={() => navigate(sectionHref(project.uuid, 'k8s'))}
                />
              ))
            ) : (
              <NotOrderedCard
                icon={<CubeIcon size={20} weight="bold" />}
                title={translate('Kubernetes cluster')}
                message={translate(
                  'Not ordered for this project. Ask your service provider to add Kubernetes.',
                )}
              />
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{translate('Quick create')}</h2>
        <div className="flex flex-wrap gap-3">
          <BaseButton
            variant="secondary"
            iconNode={<PlusIcon weight="bold" />}
            label={translate('New virtual machine')}
            disabled={!hasCompute}
            disabledReason={translate(
              'A virtual machine runs on a compute quota, and this project has none.',
            )}
            onClick={() => navigate(newVmHref(project.uuid))}
          />
        </div>
      </section>
    </div>
  );
};
