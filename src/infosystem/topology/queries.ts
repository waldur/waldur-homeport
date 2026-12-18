import { useQuery } from '@tanstack/react-query';
import { Dependency, infosystemDependenciesList } from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { translate } from '@/i18n';

import { detailOf, getConfidence } from './detection';
import { TopologyEdge } from './graph';

export const DEPENDENCIES_QUERY_KEY = 'InfosystemDependencies';

/**
 * The connections between the infosystem's components. A project-level user
 * gets only those between components whose details they may see: the API
 * leaves the others out.
 */
export const useDependencies = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DEPENDENCIES_QUERY_KEY, infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDependenciesList({
          query: {
            environment_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

const getDependencyStatus = (dependency: Dependency) =>
  dependency.dismissed
    ? 'dismissed'
    : dependency.confirmed
      ? 'confirmed'
      : 'pending';

export const toEdge = (dependency: Dependency): TopologyEdge => ({
  key: dependency.uuid,
  from: dependency.from_component,
  to: dependency.to_component,
  port: dependency.port,
  type: dependency.type,
  criticality: dependency.criticality,
  confidence: getConfidence(detailOf(dependency)),
  status: getDependencyStatus(dependency),
});

export const describeDependency = (dependency: Dependency) =>
  `${dependency.from_component_name} → ${dependency.to_component_name}${
    dependency.port ? ` :${dependency.port}` : ''
  }`;

/**
 * The backend's refusal of an edge that would close a cycle of depends-on
 * connections: its message, or null for any other error.
 */
export const getCycleMessage = (error: unknown): string | null => {
  const body = getErrorBody(error);
  if (!body || !Array.isArray(body.cycle)) return null;
  const message = Array.isArray(body.non_field_errors)
    ? body.non_field_errors[0]
    : undefined;
  return (
    message ||
    translate('This dependency would close a cycle: {cycle}.', {
      cycle: body.cycle.join(' → '),
    })
  );
};
