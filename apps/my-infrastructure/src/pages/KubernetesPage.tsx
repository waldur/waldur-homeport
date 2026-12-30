import { HexagonIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  Project,
  RancherCluster,
  RancherNamespace,
  rancherNamespacesList,
} from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { Column, renderFieldOrDash, Table, useTable } from 'waldur-table';
import {
  AlertItem,
  Badge,
  Card,
  CardContent,
  LoadingSpinner,
  NoResult,
  PropertyItem,
  PropertyList,
  ExternalTextLink,
} from 'waldur-ui';

import { ProjectPageHeader } from '../components';
import { portal } from '../links';
import { useClusterProjectNames, useClusters } from '../queries';

const fetchNamespaces = createFetcher(rancherNamespacesList);

/** The API endpoint(s) a cluster is reached at, as a list. */
const endpoints = (cluster: RancherCluster): string[] =>
  Array.isArray(cluster.access_url)
    ? cluster.access_url
    : cluster.access_url
      ? [cluster.access_url]
      : [];

/** A namespace's state as a word, capitalised: "Active", "Terminating". */
const namespaceState = (state: string) => {
  switch (state.toLowerCase()) {
    case 'active':
      return translate('Active');
    case 'terminating':
      return translate('Terminating');
    default:
      return state.charAt(0).toUpperCase() + state.slice(1);
  }
};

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
        render: ({ row }) => <>{row.name}</>,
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
            >
              {namespaceState(row.runtime_state)}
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
      // Column pinning is for wide data tables; here it is noise.
      toggleColumnPin={undefined}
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
      <SectionCard
        title={translate('Kubernetes cluster')}
        description={cluster.name}
        actions={
          cluster.marketplace_resource_uuid ? (
            <ExternalTextLink
              href={portal.resource(cluster.marketplace_resource_uuid)}
            >
              {translate('All details in the portal')}
            </ExternalTextLink>
          ) : null
        }
      >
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
      </SectionCard>
      <AlertItem
        type="floating"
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
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('Kubernetes')}
        description={translate(
          'The Kubernetes cluster preordered for this project, and its namespaces.',
        )}
      />
      {clusters.isLoading ? (
        <LoadingSpinner />
      ) : clusters.isError ? (
        <NoResult
          icon={<WarningCircleIcon weight="bold" size={24} />}
          title={translate('Could not load the clusters')}
          message={translate('Check your connection and try again.')}
          noAction
        />
      ) : clusters.data?.length ? (
        clusters.data.map((cluster) => (
          <ClusterSection key={cluster.uuid} cluster={cluster} />
        ))
      ) : (
        <Card>
          <CardContent>
            <NoResult
              icon={<HexagonIcon weight="bold" size={24} />}
              title={translate('No Kubernetes cluster')}
              message={translate(
                'This project does not have a cluster preordered. Ask your service provider to add it.',
              )}
              noAction
            />
          </CardContent>
        </Card>
      )}
    </Page>
  );
};
