import { FC } from 'react';
import {
  proposalProtectedCallsOfferingOptionalToAccept,
  RequestedOffering,
} from 'waldur-js-client';

import { PropertyList } from 'waldur-ui';

import { BooleanEditField, EditFieldProvider } from '@/form/editFields';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Call } from '@/proposals/types';

interface CallOfferingOptionalToAcceptFieldProps {
  offering: RequestedOffering;
  call: Pick<Call, 'uuid'>;
  refetch(): void;
  readOnlyReason?: string;
}

/**
 * Whether an applicant may decline what is awarded on this offering while
 * accepting the rest of the award: support or training offered alongside the
 * resources, say. A declined item is not provisioned. The backend keeps the
 * offering optional once an applicant has declined an item on it.
 */
export const CallOfferingOptionalToAcceptField: FC<
  CallOfferingOptionalToAcceptFieldProps
> = ({ offering, call, refetch, readOnlyReason }) => {
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: Record<string, any>) =>
      proposalProtectedCallsOfferingOptionalToAccept({
        path: { uuid: call.uuid, obj_uuid: offering.uuid },
        body: { optional_to_accept: Boolean(body.optional_to_accept) },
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
      <PropertyList>
        <BooleanEditField
          name="optional_to_accept"
          label={translate('Optional to accept')}
          description={translate(
            'The applicant may decline what is awarded on this offering while accepting the rest of the award. A declined item is not provisioned.',
          )}
          disabled={Boolean(readOnlyReason)}
        />
      </PropertyList>
    </EditFieldProvider>
  );
};
