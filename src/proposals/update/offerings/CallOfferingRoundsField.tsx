import { FC } from 'react';
import {
  proposalProtectedCallsOfferingRounds,
  RequestedOffering,
} from 'waldur-js-client';

import { EditFieldProvider, SelectEditField } from '@/form/editFields';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Call } from '@/proposals/types';

/** The rounds an offering is limited to, by name; none means every round. */
export const formatOfferingRounds = (
  offering: Pick<RequestedOffering, 'rounds'>,
  call: Pick<Call, 'rounds'>,
) =>
  offering.rounds?.length
    ? call.rounds
        .filter((round) => offering.rounds.includes(round.uuid))
        .map((round) => round.name)
        .join(', ')
    : translate('All rounds');

interface CallOfferingRoundsFieldProps {
  offering: RequestedOffering;
  call: Pick<Call, 'uuid' | 'rounds'>;
  refetch(): void;
  readOnlyReason?: string;
}

/**
 * The rounds whose proposals may request the offering, editable in any
 * offering state. A row: the caller holds the `PropertyList`.
 */
export const CallOfferingRoundsField: FC<CallOfferingRoundsFieldProps> = ({
  offering,
  call,
  refetch,
  readOnlyReason,
}) => {
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: Record<string, any>) =>
      proposalProtectedCallsOfferingRounds({
        path: { uuid: call.uuid, obj_uuid: offering.uuid },
        body: { rounds: body.rounds || [] },
      }),
    successMessage: translate('Rounds have been updated.'),
    errorMessage: translate('Unable to update rounds.'),
    refetch,
    closeModal: false,
  });

  return (
    <EditFieldProvider
      scope={offering}
      callback={mutateAsync}
      readOnlyReason={readOnlyReason}
    >
      <SelectEditField
        name="rounds"
        label={translate('Rounds')}
        description={translate(
          'Only proposals of these rounds may request this offering. Leave empty for all rounds.',
        )}
        options={call.rounds}
        getOptionValue={(round) => round.uuid}
        getOptionLabel={(round) => round.name}
        isMulti
        simpleValue
        isClearable
        emptyValue={[]}
        placeholder={translate('All rounds')}
        disabled={Boolean(readOnlyReason)}
        renderValue={() => formatOfferingRounds(offering, call)}
      />
    </EditFieldProvider>
  );
};
