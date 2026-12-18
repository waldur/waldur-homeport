import { useQuery } from '@tanstack/react-query';
import {
  infosystemEnvironmentsDetectProposedDependencies,
  infosystemEnvironmentsDiscover,
  marketplaceResourcesList,
} from 'waldur-js-client';

import { getAllPages } from '@/core/api';
import { OWN_ERROR_STATE } from '@/core/queryRetry';

import { DraftComponent } from './model';

// The states discovery leaves out too: a resource being created may never
// come up, a terminated one is gone.
const LISTED_STATES = ['OK', 'Erred', 'Updating', 'Terminating'] as const;

/**
 * The resources an infosystem may hold: those of its project, or of its
 * whole organization. Every page, as the wizard filters them itself.
 */
export const useScopeResources = (
  customerUuid: string | undefined,
  projectUuid: string | undefined,
) =>
  useQuery({
    queryKey: ['InfosystemCreateResources', customerUuid, projectUuid],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceResourcesList({
          query: {
            ...(projectUuid
              ? { project_uuid: projectUuid }
              : { customer_uuid: customerUuid }),
            state: [...LISTED_STATES],
            page,
            page_size: 200,
            o: ['name'],
          },
        }),
      ),
    enabled: Boolean(customerUuid),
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
      infosystemEnvironmentsDiscover({
        body: { customer: customerUuid, project: projectUuid },
      }).then((response) => ({
        held: response.data.held,
        containers: response.data.containers || [],
      })),
    enabled: Boolean(customerUuid),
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
    queryKey: [
      'InfosystemCreateSuggestions',
      customerUuid,
      projectUuid,
      resources,
    ],
    queryFn: () =>
      infosystemEnvironmentsDiscover({
        body: { customer: customerUuid, project: projectUuid, resources },
      }).then((response) => response.data),
    // The project is optional: an organization-wide infosystem has none.
    enabled: enabled && Boolean(customerUuid),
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
    queryKey: ['InfosystemCreateDetect', customerUuid, projectUuid, signature],
    queryFn: () =>
      infosystemEnvironmentsDetectProposedDependencies({
        body: {
          customer: customerUuid,
          project: projectUuid,
          components: components.map((component) => ({
            name: component.name.trim(),
            resources: component.resources.map((resource) => resource.uuid),
          })),
        },
      }).then((response) => response.data),
    // The project is optional: an organization-wide infosystem has none.
    enabled: enabled && Boolean(customerUuid),
    meta: OWN_ERROR_STATE,
    retry: false,
  });
