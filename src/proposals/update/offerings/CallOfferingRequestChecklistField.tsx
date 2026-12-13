import { FC, useMemo } from 'react';
import {
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsOfferingRequestChecklist,
  RequestedOffering,
} from 'waldur-js-client';

import { PropertyList } from 'waldur-ui';

import { AsyncSelectEditField, EditFieldProvider } from '@/form/editFields';
import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Call } from '@/proposals/types';

/**
 * The form held as the offering's request checklist: the API keeps it as a
 * bare UUID beside its name, the picker shows an option object.
 */
export const formatRequestChecklist = (
  value: unknown,
  offering: Pick<RequestedOffering, 'request_checklist_name'>,
) => {
  if (!value) return null;
  if (typeof value === 'string') {
    return { uuid: value, name: offering.request_checklist_name || value };
  }
  return value;
};

/** The API takes the form as a bare UUID, or `null` to ask nothing. */
export const normalizeRequestChecklist = (value: any): string | null =>
  value?.uuid ?? (value || null);

interface CallOfferingRequestChecklistFieldProps {
  offering: RequestedOffering;
  call: Pick<Call, 'uuid' | 'customer_uuid'>;
  refetch(): void;
  readOnlyReason?: string;
}

/**
 * The questions asked on each resource request for this offering: a
 * resource request form, picked among the call organisation's and the shared
 * ones. Fixed by the backend once a proposal has requested the offering.
 */
export const CallOfferingRequestChecklistField: FC<
  CallOfferingRequestChecklistFieldProps
> = ({ offering, call, refetch, readOnlyReason }) => {
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: Record<string, any>) =>
      proposalProtectedCallsOfferingRequestChecklist({
        path: { uuid: call.uuid, obj_uuid: offering.uuid },
        body: {
          request_checklist: normalizeRequestChecklist(body.request_checklist),
        },
      }),
    successMessage: translate('Request questions have been updated.'),
    errorMessage: translate('Unable to update request questions.'),
    refetch,
    closeModal: false,
  });

  const loadOptions = useMemo(
    () =>
      createLoadOptions(
        proposalProtectedCallsAvailableComplianceChecklistsList,
        'name',
        {
          checklist_type: 'resource_request',
          customer_uuid: call.customer_uuid,
          call_uuid: call.uuid,
        },
      ),
    [call.customer_uuid, call.uuid],
  );

  return (
    <EditFieldProvider
      scope={offering}
      callback={mutateAsync}
      readOnlyReason={readOnlyReason}
    >
      <PropertyList>
        <AsyncSelectEditField
          name="request_checklist"
          label={translate('Request questions')}
          description={translate(
            'A resource request form whose questions the applicant answers on each request for this offering. Cannot be changed once a proposal has requested the offering.',
          )}
          loadOptions={loadOptions}
          getOptionValue={(option) => option.uuid}
          getOptionLabel={(option) => option.name}
          format={(value) => formatRequestChecklist(value, offering)}
          emptyValue={null}
          isClearable
          placeholder={translate('No questions')}
          disabled={Boolean(readOnlyReason)}
          renderValue={() =>
            offering.request_checklist_name || translate('No questions')
          }
        />
      </PropertyList>
    </EditFieldProvider>
  );
};
