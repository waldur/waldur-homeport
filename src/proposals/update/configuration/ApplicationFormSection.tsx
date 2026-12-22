import { useQueryClient } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsStartApplicationForm,
} from 'waldur-js-client';

import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
  FormUse,
  formUseOptions,
  replacedFormMessage,
  SharedFormBadge,
} from 'waldur-proposals';
import { PropertyCard, PropertyList, RadioGroup } from 'waldur-ui';

import { EditFieldProvider, withEditField } from '@/form/editFields';
import { AsyncSelectField } from '@/form/select/AsyncSelectField';
import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { useConfirmReplaceForm } from '@/proposals/update/useConfirmReplaceForm';
import { useUpdateCall } from '@/proposals/update/useUpdateCall';
import { getCallReadOnlyReason } from '@/proposals/utils';
import { useNotify } from '@/store/notify';

/** A form the picker offers, with how the call takes it up when shared. */
interface PickedForm {
  uuid: string;
  name: string;
  owned_by_call?: boolean;
  use?: FormUse;
}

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

/**
 * Whether the call is asked how to take up the picked form: one newly
 * picked that is not the call's own.
 */
export const asksFormUse = (
  value: PickedForm | string | null | undefined,
  call: Pick<Call, 'compliance_checklist'>,
): value is PickedForm =>
  typeof value === 'object' &&
  value !== null &&
  value.uuid !== call.compliance_checklist &&
  !value.owned_by_call;

interface ApplicationFormFieldProps {
  input: any;
  call: Call;
  loadOptions: any;
}

/**
 * The form picker and, for a shared form, the choice between a copy of the
 * call's own and the original. The choice rides on the picked option
 * (`use`), so the dialog's one value carries both.
 */
const ApplicationFormField: FC<ApplicationFormFieldProps> = ({
  input,
  call,
  loadOptions,
}) => {
  const value = input.value;
  return (
    <div className="flex flex-col gap-4">
      <AsyncSelectField
        input={{
          ...input,
          onChange: (option: PickedForm | null) =>
            input.onChange(option ? { ...option, use: 'copy' } : null),
        }}
        meta={undefined as any}
        loadOptions={loadOptions}
        getOptionValue={(option: PickedForm) => option.uuid}
        getOptionLabel={(option: PickedForm) => option.name}
        isClearable={true}
        placeholder={translate('Select an application form (optional)')}
      />
      {asksFormUse(value, call) && (
        <RadioGroup
          name={`${input.name}_use`}
          label={translate('How this call uses the form')}
          options={formUseOptions()}
          value={value.use ?? 'copy'}
          onValueChange={(use) => input.onChange({ ...value, use })}
        />
      )}
    </div>
  );
};

const ApplicationFormEditField = withEditField(ApplicationFormField);

/**
 * Gives the call a copy of a shared form, asking first when the copy would
 * replace a form of the call's own. Rejects when the user declines or the
 * server refuses, which keeps the edit dialog open.
 */
const useCopyApplicationForm = (call: Call, refetch: () => void) => {
  const confirmReplace = useConfirmReplaceForm();
  const queryClient = useQueryClient();
  const { showSuccess, showErrorResponse } = useNotify();
  return async (form: PickedForm) => {
    // The form the page shows now: the server refuses the copy when the
    // call has another one by then.
    const replacing = call.compliance_checklist ?? null;
    if (replacing && !call.compliance_checklist_shared) {
      const steps = await queryClient
        .fetchQuery({
          queryKey: callWorkflowStepsKey(call.uuid),
          queryFn: () => fetchCallWorkflowSteps(call.uuid),
        })
        .catch(() => undefined);
      const confirmed = await confirmReplace(
        call.compliance_checklist_name,
        replacedFormMessage(call, steps),
      );
      if (!confirmed) {
        throw new Error('Cancelled');
      }
    }
    try {
      await proposalProtectedCallsStartApplicationForm({
        path: { uuid: call.uuid },
        body: {
          source: 'template',
          checklist: form.uuid,
          name: form.name,
          replace: replacing !== null,
          replacing,
        },
      });
    } catch (error) {
      showErrorResponse(error, translate('Unable to copy the form.'));
      throw error;
    }
    showSuccess(translate('The call has its own copy of the form.'));
    refetch();
    await queryClient.invalidateQueries({ queryKey: ['Call', call.uuid] });
  };
};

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
  const copyForm = useCopyApplicationForm(props.call, props.refetch);

  const handleSubmit = (formData: Record<string, any>) => {
    const picked = formData.compliance_checklist;
    if (asksFormUse(picked, props.call) && (picked.use ?? 'copy') === 'copy') {
      return copyForm(picked);
    }
    return updateCall({
      ...formData,
      compliance_checklist: normalizeApplicationForm(picked),
    });
  };

  // Naming the call keeps other calls' own forms out of the list, as the
  // backend refuses to attach one, and marks the call's own.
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
          <ApplicationFormEditField
            name="compliance_checklist"
            label={translate('Application form')}
            description={translate(
              'The form applicants fill in for a proposal. Can only be changed when no proposals exist for this call.',
            )}
            call={props.call}
            loadOptions={loadForms}
            format={(value) => formatApplicationForm(value, props.call)}
            emptyValue={null}
            disabled={props.isReadOnly || props.call.has_proposals}
            tooltip={
              !props.isReadOnly && props.call.has_proposals
                ? translate(
                    'The application form cannot be changed once proposals exist for this call.',
                  )
                : undefined
            }
            renderValue={() =>
              props.call.compliance_checklist_name ? (
                <span className="inline-flex items-center gap-2">
                  {props.call.compliance_checklist_name}
                  {props.call.compliance_checklist_shared && (
                    <SharedFormBadge />
                  )}
                </span>
              ) : (
                translate('Not configured')
              )
            }
          />
        </PropertyList>
      </EditFieldProvider>
    </PropertyCard>
  );
};
