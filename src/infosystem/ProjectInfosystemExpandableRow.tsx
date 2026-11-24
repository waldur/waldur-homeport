import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  Binding,
  Infosystem,
  infosystemBindingsCount,
  infosystemBindingsList,
  infosystemDependenciesList,
  infosystemsAnalysisRetrieve,
  infosystemsEstimate,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { fetchResultCount } from '@/core/api';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { useProject } from '@/workspace/hooks';

import { isCostEstimationVisible, isResilienceVisible } from './features';

/** "web: web-1, web-2", one line per component. */
export const groupByComponent = (bindings: Binding[]) => {
  const groups = new Map<string, string[]>();
  bindings.forEach((binding) => {
    const names = groups.get(binding.component_name) || [];
    names.push(binding.scope_name || binding.resource_name);
    groups.set(binding.component_name, names);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([component, names]) => `${component}: ${names.sort().join(', ')}`);
};

/**
 * What an infosystem means for the project in the workspace: its components
 * holding the project's resources, how much of it lies elsewhere, the
 * dependencies reaching those components, and, where the modules are on,
 * their single points of failure and what they cost.
 */
export const ProjectInfosystemExpandableRow: FC<{ row: Infosystem }> = ({
  row,
}) => {
  const project = useProject();
  const projectUuid = project?.uuid;
  const showResilience = isResilienceVisible();
  const showCost = isCostEstimationVisible();

  const local = useQuery({
    queryKey: ['ProjectInfosystemBindings', row.uuid, projectUuid],
    queryFn: () =>
      infosystemBindingsList({
        query: {
          infosystem_uuid: row.uuid,
          resource_project_uuid: projectUuid,
          is_live: true,
          page_size: 100,
        },
      }).then((response) => response.data),
    enabled: Boolean(projectUuid),
  });
  const total = useQuery({
    queryKey: ['InfosystemLiveBindingsCount', row.uuid],
    queryFn: () =>
      infosystemBindingsCount({
        query: { infosystem_uuid: row.uuid, is_live: true },
      }).then((result) => fetchResultCount(result) || 0),
  });
  const dependencies = useQuery({
    queryKey: ['ProjectInfosystemDependencies', row.uuid],
    queryFn: () =>
      infosystemDependenciesList({
        query: { infosystem_uuid: row.uuid, page_size: 100 },
      }).then((response) => response.data),
  });
  const analysis = useQuery({
    queryKey: ['InfosystemAnalysis', row.uuid],
    queryFn: () =>
      infosystemsAnalysisRetrieve({ path: { uuid: row.uuid } }).then(
        (response) => response.data,
      ),
    enabled: showResilience,
  });
  const estimate = useQuery({
    queryKey: ['ProjectInfosystemCost', row.uuid],
    queryFn: () =>
      infosystemsEstimate({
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
      (dependencies.data || [])
        .filter(
          (dependency) =>
            !dependency.dismissed &&
            (components.has(dependency.from_component_name) ||
              components.has(dependency.to_component_name)),
        )
        .map((dependency) =>
          dependency.port
            ? translate('{from} → {to} on port {port}', {
                from: dependency.from_component_name,
                to: dependency.to_component_name,
                port: dependency.port,
              })
            : translate('{from} → {to}', {
                from: dependency.from_component_name,
                to: dependency.to_component_name,
              }),
        ),
    [dependencies.data, components],
  );

  if (local.isLoading) return <LoadingSpinner />;
  const bindings = local.data || [];
  const elsewhere =
    total.data === undefined
      ? undefined
      : Math.max(total.data - bindings.length, 0);
  const singlePoints = (analysis.data?.single_points_of_failure || []).filter(
    (name) => components.has(name),
  );
  const projectCost = estimate.data
    ? estimate.data.resources
        .filter((resource) => resource.project_uuid === projectUuid)
        .reduce((sum, resource) => sum + Number(resource.current || 0), 0)
    : undefined;

  return (
    <PropertyList variant="summary">
      <PropertyItem
        label={translate('Belongs to this project')}
        value={propVal.boolean(row.project === projectUuid)}
      />
      <PropertyItem
        label={translate('Components here')}
        value={
          bindings.length
            ? groupByComponent(bindings).join('; ')
            : translate(
                'None of its components holds a resource of this project.',
              )
        }
      />
      <PropertyItem
        label={translate('Resources in other projects')}
        value={propVal.count(elsewhere)}
      />
      {crossing.length > 0 && (
        <PropertyItem
          label={translate('Dependencies of these components')}
          value={crossing.join('; ')}
        />
      )}
      {showResilience && analysis.data && (
        <PropertyItem
          label={translate('Single points of failure here')}
          value={
            singlePoints.length
              ? singlePoints.join(', ')
              : translate('None among these components.')
          }
        />
      )}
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
  );
};
