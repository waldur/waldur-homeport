import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  ProtectedCall,
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsList,
  proposalProtectedCallsRetrieve,
} from 'waldur-js-client';
import { useGrants } from 'waldur-shell';

import { canUpdateCall } from './permissions';

export const CALL_FORMS_QUERY_KEY = 'call-forms';

/**
 * A call's form, its questions and who may edit it are changed in the portal,
 * usually open in another tab: read them again on every return to this one.
 */
const REFRESH_ON_RETURN = { refetchOnWindowFocus: 'always' } as const;

export type EditableCall = Pick<
  ProtectedCall,
  | 'uuid'
  | 'name'
  | 'slug'
  | 'manager_uuid'
  | 'customer_uuid'
  | 'customer_name'
  | 'compliance_checklist'
  | 'compliance_checklist_name'
>;

/**
 * The calls whose form the user may edit. The list endpoint also returns calls
 * the user only reads (a reviewer's), so it is narrowed here. Archived calls
 * are read-only for everyone.
 */
export const useEditableCalls = () => {
  const grants = useGrants(REFRESH_ON_RETURN);
  const calls = useQuery<EditableCall[]>({
    queryKey: [CALL_FORMS_QUERY_KEY, 'calls'],
    queryFn: () =>
      getAllPages((page) =>
        proposalProtectedCallsList({
          query: {
            state: ['draft', 'active'],
            field: [
              'uuid',
              'name',
              'slug',
              'manager_uuid',
              'customer_uuid',
              'customer_name',
              'compliance_checklist',
              'compliance_checklist_name',
            ],
            o: ['name'],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    ...REFRESH_ON_RETURN,
  });
  const data = useMemo(
    () => calls.data?.filter((call) => canUpdateCall(grants.data, call)),
    [calls.data, grants.data],
  );
  return {
    data,
    isLoading: calls.isLoading || grants.isLoading,
    // A failed refetch keeps the loaded page rather than replace it.
    isError: calls.isLoadingError || grants.isLoadingError,
    refetch: () => Promise.all([calls.refetch(), grants.refetch()]),
  };
};

/**
 * The call's form as its organization's list of forms describes it; null when
 * the list leaves it out.
 */
export const useCallForm = (call: EditableCall) =>
  useQuery({
    queryKey: [
      CALL_FORMS_QUERY_KEY,
      'form',
      call.customer_uuid,
      call.compliance_checklist,
    ],
    queryFn: async () => {
      const { data } =
        await proposalProtectedCallsAvailableComplianceChecklistsList({
          query: { customer_uuid: call.customer_uuid },
        });
      return (
        data?.find((form) => form.uuid === call.compliance_checklist) ?? null
      );
    },
    ...REFRESH_ON_RETURN,
  });

/**
 * Whether the call has proposals, after which its form can no longer be
 * chosen. Asked for one call at a time: the list would count them per call.
 */
export const useHasProposals = (callUuid: string) =>
  useQuery({
    queryKey: [CALL_FORMS_QUERY_KEY, 'has-proposals', callUuid],
    queryFn: async () => {
      const { data } = await proposalProtectedCallsRetrieve({
        path: { uuid: callUuid },
        query: { field: ['has_proposals'] },
      });
      return Boolean(data?.has_proposals);
    },
    ...REFRESH_ON_RETURN,
  });
