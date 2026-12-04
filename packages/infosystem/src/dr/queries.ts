import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  fetchResultCount,
  getAllPages,
  MAX_PAGE_SIZE,
} from 'waldur-api-client';
import {
  DrGate,
  InfosystemEnvironment,
  infosystemDrOperationsList,
  infosystemDrPackagesCount,
  infosystemDrPackagesList,
  infosystemDrProfilesList,
  infosystemDrStoresList,
  infosystemEnvironmentsDrPolicyRetrieve,
  infosystemEnvironmentsDrRecoveryPlanRetrieve,
} from 'waldur-js-client';

import { ACTIVE_STATES, DR_QUERY_KEY } from './labels';

/** How often an operation still going is asked about again. */
const ACTIVE_POLL_INTERVAL = 10000;

/** The operations whose plan and gates are configured. */
export type DrPlanOperation = 'recover' | 'validate' | 'failback';

/**
 * A gate as the API gives it, with the fields the SDK does not have yet:
 * the operation it belongs to, the boot level it stands before, and whether
 * it is enabled. Its position may be any of the operation's.
 */
export type PlanGate = Omit<DrGate, 'position'> & {
  position?: string;
  operation?: DrPlanOperation;
  level?: number | null;
  is_enabled?: boolean;
};

export interface DrPlanStepRow {
  type: 'step';
  key: string;
  stage: string;
  title: string;
  level: number | null;
  phase: string | null;
  components: string[];
  estimate_seconds: number | null;
}

export interface DrPlanGateRow {
  type: 'gate';
  key: string;
  stage: string;
  gate: PlanGate;
}

export type DrPlanRow = DrPlanStepRow | DrPlanGateRow;

/** Where a new gate may be inserted. */
interface DrPlanSlot {
  position: string;
  level: number | null;
  after_key: string | null;
  label: string;
}

export interface DrPlanFinding {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  gate: string | null;
}

/** An operation's plan: its steps and gates in run order. Not in the SDK yet. */
export interface DrPlan {
  operation: DrPlanOperation;
  available: boolean;
  unavailable_reason: string;
  rto_seconds: number | null;
  total_seconds: number | null;
  rows: DrPlanRow[];
  slots: DrPlanSlot[];
  findings: DrPlanFinding[];
}

/** The plan of an operation: what it would run now, gates included. */
export const useDrPlan = (
  infosystemUuid: string,
  operation: DrPlanOperation,
  /** The target profile to estimate on; the policy's first by default. */
  profile?: string,
) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'plan', infosystemUuid, operation, profile],
    // The SDK has no function for the endpoint yet: a sibling detail
    // action's, pointed at it, keeps the client's auth and base URL.
    queryFn: () =>
      infosystemEnvironmentsDrRecoveryPlanRetrieve({
        path: { uuid: infosystemUuid },
        url: '/api/infosystems/{uuid}/dr_plan/',
        query: profile ? { operation, profile_uuid: profile } : { operation },
      } as any).then((response) => response.data as unknown as DrPlan),
  });

/** What a recovery would do now onto a profile's target, and its gaps. */
export const useRecoveryPlan = (infosystemUuid: string, profile?: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'recovery-plan', infosystemUuid, profile],
    queryFn: () =>
      infosystemEnvironmentsDrRecoveryPlanRetrieve({
        path: { uuid: infosystemUuid },
        ...(profile ? { query: { profile_uuid: profile } } : {}),
      }).then((response) => response.data),
  });

/** The infosystem's policy: defaults, without `created`, until one is saved. */
export const useDrPolicy = (infosystem: InfosystemEnvironment) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'policy', infosystem.uuid],
    queryFn: () =>
      infosystemEnvironmentsDrPolicyRetrieve({
        path: { uuid: infosystem.uuid },
      }).then((response) => response.data),
  });

/** The organization's package stores. */
export const useDrStores = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'stores', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrStoresList({
          query: {
            customer_uuid: customerUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/** The organization's restore targets. */
export const useDrProfiles = (customerUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'profiles', customerUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrProfilesList({
          query: {
            customer_uuid: customerUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/**
 * The operation of the infosystem still going, followed while there is one;
 * null when none is.
 */
export const useActiveOperation = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'active', infosystemUuid],
    queryFn: () =>
      infosystemDrOperationsList({
        query: {
          environment_uuid: infosystemUuid,
          state: ACTIVE_STATES as any,
          page_size: 1,
        },
      }).then((response) => response.data[0] || null),
    enabled: Boolean(infosystemUuid),
    refetchInterval: (query) =>
      query.state.data ? ACTIVE_POLL_INTERVAL : false,
  });

/** The stored packages of the infosystem, the newest first. */
export const usePackages = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'packages', infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrPackagesList({
          query: {
            environment_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/**
 * Refreshes what an operation changes once it ends: the header (freshness,
 * last validation, package count) and the operations, validations and
 * packages tables, which would otherwise keep showing it as running.
 */
export const useRefreshWhenOperationEnds = (infosystemUuid: string) => {
  const queryClient = useQueryClient();
  const active = useActiveOperation(infosystemUuid).data;
  const previous = useRef(active);
  useEffect(() => {
    // Undefined while it loads; null once no operation is going.
    if (previous.current && active === null) {
      queryClient.invalidateQueries({ queryKey: [DR_QUERY_KEY] });
      for (const table of [
        'InfosystemDrOperations',
        'InfosystemDrValidations',
        'InfosystemDrPackages',
      ]) {
        queryClient.invalidateQueries({
          queryKey: ['table', `${table}-${infosystemUuid}`],
        });
      }
    }
    previous.current = active;
  }, [active, infosystemUuid, queryClient]);
};

export const usePackageCount = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'packages-count', infosystemUuid],
    queryFn: () =>
      infosystemDrPackagesCount({
        query: { environment_uuid: infosystemUuid },
      }).then(fetchResultCount),
  });
