import { useQuery } from '@tanstack/react-query';
import { proposalProtectedCallsStepChecklistsList } from 'waldur-js-client';

import { OfferedStepForm } from './stepForm';

/**
 * The forms a step of the call may take up: the call-manager-accessible
 * catalogue (workflow-step forms only), not the staff-only checklist admin
 * API, which refuses call managers. Limited to the forms the call's
 * organization may use, without other calls' own, and marking the call's
 * own.
 */
export const useStepForms = (
  callUuid: string,
  customerUuid: string | undefined,
  enabled = true,
) =>
  useQuery<OfferedStepForm[]>({
    queryKey: ['workflowStepChecklists', customerUuid, callUuid],
    queryFn: () =>
      proposalProtectedCallsStepChecklistsList({
        query: {
          ...(customerUuid ? { customer_uuid: customerUuid } : {}),
          call_uuid: callUuid,
        },
      }).then((response) => response.data ?? []),
    refetchOnWindowFocus: false,
    enabled,
  });
