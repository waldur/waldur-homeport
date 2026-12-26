import { FC } from 'react';
import {
  proposalProtectedCallsOfferingSingleRequestPerProposal,
  RequestedOffering,
} from 'waldur-js-client';

import { BooleanEditField, EditFieldProvider } from '@/form/editFields';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Call } from '@/proposals/types';

interface CallOfferingSingleRequestFieldProps {
  offering: RequestedOffering;
  call: Pick<Call, 'uuid'>;
  refetch(): void;
  readOnlyReason?: string;
}

/**
 * Whether a proposal may hold at most one request for this offering, and its
 * award one item on it: one storage allocation per project, say. The backend
 * refuses to switch it on while a draft holds several. A row: the caller holds
 * the `PropertyList`.
 */
export const CallOfferingSingleRequestField: FC<
  CallOfferingSingleRequestFieldProps
> = ({ offering, call, refetch, readOnlyReason }) => {
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: Record<string, any>) =>
      proposalProtectedCallsOfferingSingleRequestPerProposal({
        path: { uuid: call.uuid, obj_uuid: offering.uuid },
        body: {
          single_request_per_proposal: Boolean(
            body.single_request_per_proposal,
          ),
        },
      }),
    successMessage: translate('The offering has been updated.'),
    errorMessage: translate('Unable to update the offering.'),
    refetch,
    closeModal: false,
  });

  return (
    <EditFieldProvider
      scope={offering}
      callback={mutateAsync}
      readOnlyReason={readOnlyReason}
    >
      <BooleanEditField
        name="single_request_per_proposal"
        label={translate('One request per proposal')}
        description={translate(
          'A proposal may request this offering once, and be awarded one item on it.',
        )}
        disabled={Boolean(readOnlyReason)}
      />
    </EditFieldProvider>
  );
};
