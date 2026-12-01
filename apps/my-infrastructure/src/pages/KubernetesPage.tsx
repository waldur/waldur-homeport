import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  Project,
  RancherCluster,
  RancherNamespace,
  rancherNamespacesList,
} from 'waldur-js-client';
import { Column, renderFieldOrDash, Table, useTable } from 'waldur-table';
import {
  AlertItem,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  LoadingSpinner,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { PageHeader } from '../components';
import { portalResourceUrl } from '../links';
import { useClusterProjectNames, useClusters } from '../queries';

const fetchNamespaces = createFetcher(rancherNamespacesList);

/** The API endpoint(s) a cluster is reached at, as a list. */
const endpoints = (cluster: RancherCluster): string[] =>
  Array.isArray(cluster.access_url)
    ? cluster.access_url
    : cluster.access_url
      ? [cluster.access_url]
      : [];

const ClusterNamespaces = ({ cluster }: { cluster: RancherCluster }) => {
  const projectNames = useClusterProjectNames(cluster.uuid);
  const filter = useMemo(
    () => ({ cluster_uuid: cluster.uuid, o: ['name'] }),
    [cluster.uuid],
  );
  const tableProps = useTable({
    table: `my-infrastructure-namespaces-${cluster.uuid}`,
    fetchData: fetchNamespaces,
    filter,
  });
  const names = projectNames.data;
  const columns = useMemo<Column<RancherNamespace>[]>(
    () => [
      {
        title: translate('Namespace'),
        orderField: 'name',
        render: ({ row }) => <span className="font-medium">{row.name}</span>,
      },
      {
        title: translate('Rancher project'),
        render: ({ row }) => (
          <>{renderFieldOrDash(row.project ? names?.[row.project] : null)}</>
        ),
      },
      {
        title: translate('Status'),
        render: ({ row }) =>
          row.runtime_state ? (
            <Badge
              variant={row.runtime_state === 'active' ? 'success' : 'neutral'}
              shape="pill"
              hasBullet
            >
              {row.runtime_state}
            </Badge>
          ) : (
            <>{renderFieldOrDash(null)}</>
          ),
      },
    ],
    [names],
  );
  return (
    <Table
      {...tableProps}
      columns={columns}
      verboseName={translate('namespaces')}
      // Columns run to the card's edges: no side padding inside the card.
      fullWidth
      hideTitle
      hasActionBar={false}
      minHeight="auto"
      emptyMessage={translate('No namespaces in this cluster yet.')}
    />
  );
};

/** One preordered cluster: how to reach it, then its namespaces. */
const ClusterSection = ({ cluster }: { cluster: RancherCluster }) => {
  const urls = endpoints(cluster);
  return (
    <section className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{cluster.name}</CardTitle>
          {cluster.marketplace_resource_uuid ? (
            <a
              className="inline-flex items-center gap-1 text-sm text-brand hover:underline"
              href={portalResourceUrl(cluster.marketplace_resource_uuid)}
            >
              {translate('All details in the portal')}
              <ArrowSquareOutIcon weight="bold" />
            </a>
          ) : null}
        </CardHeader>
        <CardContent>
          <PropertyList variant="summary">
            <PropertyItem
              label={translate('API endpoint')}
              value={urls}
              copyable
            />
            <PropertyItem
              label={translate('Kubernetes version')}
              value={cluster.kubernetes_version}
            />
            <PropertyItem
              label={translate('Nodes')}
              value={cluster.nodes?.length ?? 0}
            />
          </PropertyList>
        </CardContent>
      </Card>
      <AlertItem
        variant="info"
        title={translate('Creating namespaces is not available here yet')}
        body={translate(
          'Ask your service provider for a new namespace, or create one with kubectl if your access allows it.',
        )}
      />
      <ClusterNamespaces cluster={cluster} />
    </section>
  );
};

export const KubernetesPage = ({ project }: { project: Project }) => {
  const clusters = useClusters(project.uuid);
  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <PageHeader
        project={project}
        title={translate('Kubernetes')}
        description={translate(
          'The Kubernetes cluster preordered for this project, and its namespaces.',
        )}
      />
      {clusters.isLoading ? (
        <LoadingSpinner />
      ) : clusters.isError ? (
        <EmptyState
          title={translate('Could not load the clusters')}
          message={translate('Check your connection and try again.')}
        />
      ) : clusters.data?.length ? (
        clusters.data.map((cluster) => (
          <ClusterSection key={cluster.uuid} cluster={cluster} />
        ))
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              title={translate('No Kubernetes cluster')}
              message={translate(
                'This project does not have a cluster preordered. Ask your service provider to add it.',
              )}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
};
