import { useQueryClient } from '@tanstack/react-query';
import { proposalProtectedCallsPartialUpdate } from 'waldur-js-client';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { getRefusals } from '@/proposals/team/refusals';
import { Call } from '@/proposals/types';
import { useNotify } from '@/store/notify';

/** PATCHes the call, then reloads the page's copy and the cached `Call`. */
export const useUpdateCall = (
  call: Pick<Call, 'uuid'>,
  refetch?: () => void,
) => {
  const queryClient = useQueryClient();
  const { showError, showErrorResponse } = useNotify();
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: Record<string, any>) =>
      proposalProtectedCallsPartialUpdate({
        path: { uuid: call.uuid },
        body,
      }),
    successMessage: translate('The call has been updated.'),
    // A refused change says why in the backend's words, such as who of the
    // team could not be moved to the rounds; anything else as usual.
    onError: (error) => {
      const refusals = getRefusals(error);
      if (refusals.length) {
        showError(
          `${translate('Unable to update call.')} ${refusals.join(' ')}`,
        );
      } else {
        showErrorResponse(error, translate('Unable to update call.'));
      }
    },
    onSuccess: async () => {
      refetch?.();
      await queryClient.invalidateQueries({
        queryKey: ['Call', call.uuid],
      });
    },
    closeModal: false,
  });
  return mutateAsync;
};
