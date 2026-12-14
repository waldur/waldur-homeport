import { FC, useMemo } from 'react';
import { proposalProtectedCallsAvailableComplianceChecklistsList } from 'waldur-js-client';

import { PropertyCard, PropertyList } from 'waldur-ui';

import { AsyncSelectEditField, EditFieldProvider } from '@/form/editFields';
import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { useUpdateCall } from '@/proposals/update/useUpdateCall';
import { getCallReadOnlyReason } from '@/proposals/utils';

/**
 * The call stores its application form as a bare UUID, but the picker can
 * only display an option object. Seed one from the call's own form name, or
 * from the UUID itself when the name is missing, so the box never shows a
 * blank chip.
 */
export const formatApplicationForm = (
  value: any,
  call: Pick<Call, 'compliance_checklist_name'>,
) => {
  if (!value) {
    return null;
  }
  if (typeof value === 'string') {
    return { uuid: value, name: call.compliance_checklist_name || value };
  }
  return value;
};

/** The API takes the form as a bare UUID, or `null` to clear it. */
export const normalizeApplicationForm = (value: any) =>
  value?.uuid ?? (value || null);

interface ApplicationFormSectionProps {
  call: Call;
  refetch: () => void;
  isReadOnly?: boolean;
}

/** Which form applicants fill in; the API still calls it the call's
 * compliance checklist. */
export const ApplicationFormSection: FC<ApplicationFormSectionProps> = (
  props,
) => {
  const updateCall = useUpdateCall(props.call, props.refetch);

  const handleSubmit = (formData: Record<string, any>) =>
    updateCall({
      ...formData,
      compliance_checklist: normalizeApplicationForm(
        formData.compliance_checklist,
      ),
    });

  // Naming the call keeps other calls' own forms out of the list: the
  // backend refuses to attach one.
  const loadForms = useMemo(
    () =>
      createLoadOptions(
        proposalProtectedCallsAvailableComplianceChecklistsList,
        'name',
        {
          checklist_type: 'proposal_compliance',
          customer_uuid: props.call.customer_uuid,
          call_uuid: props.call.uuid,
        },
      ),
    [props.call.customer_uuid, props.call.uuid],
  );

  return (
    <PropertyCard
      bordered
      title={translate('Application form')}
      className="mb-5"
    >
      <EditFieldProvider
        scope={props.call}
        callback={handleSubmit}
        readOnlyReason={
          props.isReadOnly ? getCallReadOnlyReason(props.call) : undefined
        }
      >
        <PropertyList>
          <AsyncSelectEditField
            name="compliance_checklist"
            label={translate('Application form')}
            description={translate(
              'The form applicants fill in for a proposal. Can only be changed when no proposals exist for this call.',
            )}
            loadOptions={loadForms}
            getOptionValue={(option) => option.uuid}
            getOptionLabel={(option) => option.name}
            format={(value) => formatApplicationForm(value, props.call)}
            emptyValue={null}
            isClearable={true}
            placeholder={translate('Select an application form (optional)')}
            disabled={props.isReadOnly || props.call.has_proposals}
            tooltip={
              !props.isReadOnly && props.call.has_proposals
                ? translate(
                    'The application form cannot be changed once proposals exist for this call.',
                  )
                : undefined
            }
            renderValue={() =>
              props.call.compliance_checklist_name ||
              translate('Not configured')
            }
          />
        </PropertyList>
      </EditFieldProvider>
    </PropertyCard>
  );
};
