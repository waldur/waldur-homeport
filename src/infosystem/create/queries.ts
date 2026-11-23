import { useQuery } from '@tanstack/react-query';
import {
  customersList,
  infosystemsDetectProposedDependencies,
  infosystemsDiscover,
  marketplaceResourcesList,
  projectsList,
} from 'waldur-js-client';

import { OWN_ERROR_STATE } from '@/core/queryRetry';

import { DraftComponent } from './model';

// The states discovery leaves out too: a resource being created may never
// come up, a terminated one is gone.
const LISTED_STATES = ['OK', 'Erred', 'Updating', 'Terminating'] as const;

export const useOrganizations = (enabled: boolean) =>
  useQuery({
    queryKey: ['InfosystemCreateOrganizations'],
    queryFn: () =>
      customersList({
        query: { field: ['uuid', 'name'], page_size: 200, o: 'name' },
      }).then((response) => response.data),
    enabled,
  });

export const useProjects = (customerUuid: string | undefined) =>
  useQuery({
    queryKey: ['InfosystemCreateProjects', customerUuid],
    queryFn: () =>
      projectsList({
        query: {
          customer: [customerUuid],
          field: ['uuid', 'name'],
          page_size: 200,
          o: ['name'],
        },
      }).then((response) => response.data),
    enabled: Boolean(customerUuid),
  });

/** The resources of the project that an infosystem may hold. */
export const useProjectResources = (projectUuid: string | undefined) =>
  useQuery({
    queryKey: ['InfosystemCreateResources', projectUuid],
    queryFn: () =>
      marketplaceResourcesList({
        query: {
          project_uuid: projectUuid,
          state: [...LISTED_STATES],
          page_size: 200,
          o: ['name'],
        },
      }).then((response) => response.data),
    enabled: Boolean(projectUuid),
    meta: OWN_ERROR_STATE,
    retry: false,
  });

/**
 * Which of the project's resources other infosystems hold already, and its
 * tenants and clusters, which hold components rather than being one.
 */
export const useHeldResources = (
  customerUuid: string | undefined,
  projectUuid: string | undefined,
) =>
  useQuery({
    queryKey: ['InfosystemCreateHeld', customerUuid, projectUuid],
    queryFn: () =>
      infosystemsDiscover({
        body: { customer: customerUuid, project: projectUuid },
      }).then((response) => ({
        held: response.data.held,
        containers: response.data.containers || [],
      })),
    enabled: Boolean(customerUuid && projectUuid),
    meta: OWN_ERROR_STATE,
    retry: false,
  });

/** Components suggested for the chosen resources only. */
export const useSuggestions = (
  customerUuid: string | undefined,
  projectUuid: string | undefined,
  resources: string[],
  enabled: boolean,
) =>
  useQuery({
    queryKey: ['InfosystemCreateSuggestions', projectUuid, resources],
    queryFn: () =>
      infosystemsDiscover({
        body: { customer: customerUuid, project: projectUuid, resources },
      }).then((response) => response.data),
    enabled: enabled && Boolean(customerUuid && projectUuid),
    meta: OWN_ERROR_STATE,
    retry: false,
  });

/**
 * Connections between the proposed components, from security-group rules,
 * with the hints and notices of the detection.
 */
export const useDetectedConnections = (
  customerUuid: string | undefined,
  projectUuid: string | undefined,
  components: DraftComponent[],
  signature: string,
  enabled: boolean,
) =>
  useQuery({
    queryKey: ['InfosystemCreateDetect', projectUuid, signature],
    queryFn: () =>
      infosystemsDetectProposedDependencies({
        body: {
          customer: customerUuid,
          project: projectUuid,
          components: components.map((component) => ({
            name: component.name.trim(),
            resources: component.resources.map((resource) => resource.uuid),
          })),
        },
      }).then((response) => response.data),
    enabled: enabled && Boolean(customerUuid && projectUuid),
    meta: OWN_ERROR_STATE,
    retry: false,
  });
