import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  // CreateChecklistRequest,
  checklistsAdminCreate,
  checklistsAdminPartialUpdate,
  PatchedChecklistRequest,
  ChecklistRequest,
  // PatchedCreateChecklistRequest,
} from 'waldur-js-client';

import { isCallFormChecklistType } from 'waldur-projects';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  SubmitButton,
  StringGroup,
  SelectGroup,
  TextGroup,
} from '@/form';
import { clearToBlank } from '@/form/utils';
import { translate } from '@/i18n';
import { organizationAutocomplete } from '@/marketplace/common/autocompletes';
import { isExperimentalUiComponentsVisible } from '@/marketplace/utils';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { checklistAdminTypeOptions, checklistTypeOptions } from '../utils';

const loadOrganizations = organizationAutocomplete({
  field: ['name', 'uuid'],
  o: 'name',
});

interface ChecklistFormDialogProps {
  resolve: {
    checklistUuid?: string;
    refetch: () => void;
  };
  initialValues?: Omit<PatchedChecklistRequest, 'customer'> & {
    customer?: { uuid: string; name: string } | null;
  };
}

export const ChecklistFormDialog: FC<ChecklistFormDialogProps> = ({
  resolve: { checklistUuid, refetch },
  initialValues,
}) => {
  const isEdit = Boolean(checklistUuid);

  const onSubmitMutation = useManagedMutation<any, any, any>({
    mutationFn: (formData) => {
      const body: ChecklistRequest = {
        name: formData.name,
        description: formData.description,
        checklist_type: formData.checklist_type,
        // Empty: a checklist the whole portal shares. Only call forms belong
        // to an organization; nothing else reads it.
        customer: isCallFormChecklistType(formData.checklist_type)
          ? (formData.customer?.uuid ?? null)
          : null,
      };
      if (isEdit) {
        return checklistsAdminPartialUpdate({
          path: { uuid: checklistUuid },
          body,
        }).then((response) => response.data);
      } else {
        return checklistsAdminCreate({ body }).then(
          (response) => response.data,
        );
      }
    },
    successMessage: isEdit
      ? translate('Checklist has been updated.')
      : translate('Checklist has been added.'),
    errorMessage: isEdit
      ? translate('Unable to update checklist.')
      : translate('Unable to add checklist.'),
    refetch,
  });

  const showExperimentalUiComponents = isExperimentalUiComponentsVisible();
  const currentType = initialValues?.checklist_type;
  const allowedChecklistTypeOptions = useMemo(() => {
    const offered = showExperimentalUiComponents
      ? checklistAdminTypeOptions
      : checklistAdminTypeOptions.filter(
          (opt) => opt.value === 'project_metadata',
        );
    // A checklist being edited keeps its type, even one no longer offered
    // for new checklists, so it is shown and saved unchanged.
    return checklistTypeOptions.filter(
      (opt) =>
        opt.value === currentType ||
        offered.some((offeredOpt) => offeredOpt.value === opt.value),
    );
  }, [showExperimentalUiComponents, currentType]);

  return (
    <Form
      onSubmit={(values) => onSubmitMutation.mutateAsync(values)}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, pristine, invalid, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit
                ? translate('Edit checklist')
                : translate('Create new checklist')
            }
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  disabled={invalid || pristine}
                  submitting={submitting}
                  label={
                    isEdit ? translate('Save changes') : translate('Confirm')
                  }
                  variant="primary"
                />
              </>
            }
          >
            <StringGroup
              name="name"
              validate={required}
              placeholder={translate('e.g. GDPR Compliance')}
              label={translate('Checklist name')}
              required
              space={4}
            />

            <SelectGroup
              name="checklist_type"
              options={allowedChecklistTypeOptions}
              validate={required}
              simpleValue
              label={translate('Checklist type')}
              required
              space={4}
            />

            {isCallFormChecklistType(values.checklist_type) && (
              <AsyncSelectGroup
                name="customer"
                label={translate('Organization')}
                description={translate(
                  'Only the calls of this organization use the checklist, and only its people see it. Leave empty for a checklist the whole portal shares.',
                )}
                placeholder={translate('Shared by the whole portal')}
                loadOptions={loadOrganizations}
                debounceTimeout={500}
                defaultOptions
                getOptionValue={(option) => option.uuid}
                getOptionLabel={(option) => option.name}
                noOptionsMessage={() => translate('No organizations found')}
                isClearable={true}
                space={4}
              />
            )}

            <TextGroup
              name="description"
              placeholder={translate('Brief description of this checklist...')}
              label={translate('Description')}
              parse={clearToBlank}
              space={4}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
