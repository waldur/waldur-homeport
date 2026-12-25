import { FC } from 'react';
import {
  proposalProtectedCallsOfferingContactEmail,
  RequestedOffering,
} from 'waldur-js-client';

import { EditFieldProvider, EmailEditField } from '@/form/editFields';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Call } from '@/proposals/types';

interface CallOfferingContactFieldProps {
  offering: RequestedOffering;
  call: Pick<Call, 'uuid'>;
  refetch(): void;
  readOnlyReason?: string;
}

/**
 * Where the provider is reached about what the call awards on its offering:
 * it receives, with the applicant, the conditions the offering was accepted
 * under. A row: the caller holds the `PropertyList`.
 */
export const CallOfferingContactField: FC<CallOfferingContactFieldProps> = ({
  offering,
  call,
  refetch,
  readOnlyReason,
}) => {
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: Record<string, any>) =>
      proposalProtectedCallsOfferingContactEmail({
        path: { uuid: call.uuid, obj_uuid: offering.uuid },
        body: { contact_email: body.contact_email ?? '' },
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
      <EmailEditField
        name="contact_email"
        label={translate('Contact email')}
        description={translate(
          "Receives the conditions of an award on this offering, together with the applicant. Leave empty for the offering's managers.",
        )}
        disabled={Boolean(readOnlyReason)}
        renderValue={(value) => value || translate("The offering's managers")}
      />
    </EditFieldProvider>
  );
};
