import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  Binding,
  Dependency,
  InfosystemEnvironment,
  infosystemBindingsCount,
  infosystemBindingsList,
  infosystemDependenciesList,
  infosystemEnvironmentsAnalysisRetrieve,
  infosystemEnvironmentsEstimate,
} from 'waldur-js-client';

import { Badge, NoResult, PropertyItem, PropertyList } from 'waldur-ui';

import { fetchResultCount, getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { formatDate } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { EmbeddedTabs } from '@/table/EmbeddedTabs';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';
import { useProject } from '@/workspace/hooks';

import { isCostEstimationVisible, isResilienceVisible } from './features';

/**
 * What an infosystem means for the project in the workspace: its components
 * holding the project's resources, how much of it lies elsewhere, the
 * dependencies reaching those components, and, where the modules are on,
 * their single points of failure and what they cost.
 */
export const ProjectInfosystemExpandableRow: FC<{
  row: InfosystemEnvironment;
}> = ({ row }) => {
  const project = useProject();
  const projectUuid = project?.uuid;
  const showResilience = isResilienceVisible();
  const showCost = isCostEstimationVisible();

  const local = useQuery({
    queryKey: ['ProjectInfosystemBindings', row.uuid, projectUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemBindingsList({
          query: {
            environment_uuid: row.uuid,
            resource_project_uuid: projectUuid,
            is_live: true,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    enabled: Boolean(projectUuid),
  });
  const total = useQuery({
    queryKey: ['InfosystemLiveBindingsCount', row.uuid],
    queryFn: () =>
      infosystemBindingsCount({
        query: { environment_uuid: row.uuid, is_live: true },
      }).then((result) => fetchResultCount(result) || 0),
  });
  const dependencies = useQuery({
    queryKey: ['ProjectInfosystemDependencies', row.uuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDependenciesList({
          query: {
            environment_uuid: row.uuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });
  const analysis = useQuery({
    queryKey: ['InfosystemAnalysis', row.uuid],
    queryFn: () =>
      infosystemEnvironmentsAnalysisRetrieve({ path: { uuid: row.uuid } }).then(
        (response) => response.data,
      ),
    enabled: showResilience,
  });
  const estimate = useQuery({
    queryKey: ['ProjectInfosystemCost', row.uuid],
    queryFn: () =>
      infosystemEnvironmentsEstimate({
        path: { uuid: row.uuid },
        body: { changes: [] },
      }).then((response) => response.data),
    enabled: showCost,
    // A refusal (the organization shows no billing in its projects) is final.
    retry: false,
  });

  const components = useMemo(
    () => new Set((local.data || []).map((binding) => binding.component_name)),
    [local.data],
  );
  const crossing = useMemo(
    () =>
      (dependencies.data || []).filter(
        (dependency) =>
          !dependency.dismissed &&
          (components.has(dependency.from_component_name) ||
            components.has(dependency.to_component_name)),
      ),
    [dependencies.data, components],
  );
  const singlePoints = useMemo(
    () =>
      new Set(
        (analysis.data?.single_points_of_failure || []).map(
          (point) => point.name,
        ),
      ),
    [analysis.data],
  );
  const bindings = useMemo(
    () =>
      [...(local.data || [])].sort(
        (a, b) =>
          a.component_name.localeCompare(b.component_name) ||
          (a.scope_name || a.resource_name).localeCompare(
            b.scope_name || b.resource_name,
          ),
      ),
    [local.data],
  );

  if (local.isLoading) return <LoadingSpinner />;
  const elsewhere =
    total.data === undefined
      ? undefined
      : Math.max(total.data - bindings.length, 0);
  const projectCost = estimate.data
    ? estimate.data.resources
        .filter((resource) => resource.project_uuid === projectUuid)
        .reduce((sum, resource) => sum + Number(resource.current || 0), 0)
    : undefined;

  const resourceColumns: Column<Binding>[] = [
    {
      title: translate('Resource'),
      render: ({ row: binding }) => binding.scope_name || binding.resource_name,
    },
    {
      title: translate('Component'),
      render: ({ row: binding }) => binding.component_name,
    },
    ...(showResilience && analysis.data
      ? [
          {
            title: translate('Single point of failure'),
            render: ({ row: binding }: { row: Binding }) =>
              singlePoints.has(binding.component_name) ? (
                <Badge variant="warning">{translate('Yes')}</Badge>
              ) : (
                translate('No')
              ),
          },
        ]
      : []),
    {
      title: translate('Bound since'),
      render: ({ row: binding }) => formatDate(binding.bound_at),
    },
  ];
  const dependencyColumns: Column<Dependency>[] = [
    {
      title: translate('Source'),
      render: ({ row: dependency }) => dependency.from_component_name,
    },
    {
      title: translate('Target'),
      render: ({ row: dependency }) => dependency.to_component_name,
    },
    {
      title: translate('Port'),
      render: ({ row: dependency }) => renderFieldOrDash(dependency.port),
    },
    {
      title: translate('Protocol'),
      render: ({ row: dependency }) => renderFieldOrDash(dependency.protocol),
    },
    {
      title: translate('Type'),
      render: ({ row: dependency }) =>
        dependency.type === 'connects_to'
          ? translate('Connects to')
          : translate('Depends on'),
    },
    {
      title: translate('Status'),
      render: ({ row: dependency }) =>
        dependency.confirmed ? (
          <Badge variant="success">{translate('Confirmed')}</Badge>
        ) : (
          <Badge variant="neutral">{translate('Detected')}</Badge>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PropertyList variant="summary">
        <PropertyItem
          label={translate('Belongs to this project')}
          value={propVal.boolean(row.project === projectUuid)}
        />
        <PropertyItem
          label={translate('Resources in other projects')}
          value={propVal.count(elsewhere)}
        />
        {showCost && projectCost !== undefined && (
          <PropertyItem
            label={translate('Monthly cost of this project’s resources')}
            value={propVal.currency(projectCost)}
          />
        )}
        {row.external_ref && (
          <PropertyItem
            label={translate('External reference')}
            value={row.external_ref}
          />
        )}
      </PropertyList>
      <EmbeddedTabs
        defaultValue="resources"
        listClassName="mb-3"
        tabs={[
          {
            key: 'resources',
            title: translate('Resources ({count})', { count: bindings.length }),
            content: bindings.length ? (
              <SimpleTable<Binding> rows={bindings} columns={resourceColumns} />
            ) : (
              <NoResult
                title={translate('No resource of this project')}
                message={translate(
                  'None of its components holds a resource of this project.',
                )}
                noAction
              />
            ),
          },
          {
            key: 'dependencies',
            title: translate('Dependencies ({count})', {
              count: crossing.length,
            }),
            content: crossing.length ? (
              <SimpleTable<Dependency>
                rows={crossing}
                columns={dependencyColumns}
              />
            ) : (
              <NoResult
                title={translate('No dependencies')}
                message={translate(
                  'None is recorded for the components holding these resources.',
                )}
                noAction
              />
            ),
          },
        ]}
      />
    </div>
  );
};
