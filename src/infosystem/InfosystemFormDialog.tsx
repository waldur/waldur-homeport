import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Customer,
  Infosystem,
  InfosystemStateEnum,
  infosystemsCreate,
  infosystemsPartialUpdate,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { projectAutocomplete } from '@/marketplace/common/autocompletes';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { getStateOptions } from './utils';

interface FormValues {
  name: string;
  description?: string;
  project?: { uuid: string; name?: string } | null;
  external_ref?: string;
  state?: InfosystemStateEnum;
}

interface OwnProps {
  resolve: {
    customer: Pick<Customer, 'uuid'>;
    row?: Infosystem;
    refetch?(): void;
  };
}

export const InfosystemFormDialog: FC<OwnProps> = ({
  resolve: { customer, row, refetch },
}) => {
  const router = useRouter();
  const isEdit = Boolean(row?.uuid);
  const initialValues = useMemo<FormValues>(
    () =>
      row
        ? {
            name: row.name,
            description: row.description,
            project: row.project
              ? { uuid: row.project, name: row.project_name }
              : null,
            external_ref: row.external_ref,
            state: row.state,
          }
        : { name: '', state: 'draft' },
    [row],
  );
  const loadProjects = useMemo(
    () => projectAutocomplete(customer.uuid),
    [customer.uuid],
  );

  const mutation = useManagedMutation<Infosystem, unknown, FormValues>({
    mutationFn: (values) => {
      const body = {
        name: values.name,
        description: values.description || '',
        project: values.project?.uuid || null,
        external_ref: values.external_ref || '',
        state: values.state,
      };
      return (
        isEdit
          ? infosystemsPartialUpdate({ path: { uuid: row.uuid }, body })
          : infosystemsCreate({ body: { ...body, customer: customer.uuid } })
      ).then((response) => response.data);
    },
    successMessage: isEdit
      ? translate('Infosystem has been updated.')
      : translate('Infosystem has been created.'),
    errorMessage: isEdit
      ? translate('Unable to update infosystem.')
      : translate('Unable to create infosystem.'),
    refetch,
    onSuccess: (created) => {
      if (!isEdit && created?.uuid) {
        router.stateService.go('organization-infosystem-details', {
          infosystem_uuid: created.uuid,
        });
      }
    },
  });

  return (
    <Form<FormValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit
                ? translate('Edit infosystem')
                : translate('Add infosystem')
            }
            iconNode={
              isEdit ? (
                <PencilSimpleIcon weight="bold" />
              ) : (
                <PlusCircleIcon weight="bold" />
              )
            }
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={isEdit ? translate('Save') : translate('Create')}
                  variant="primary"
                />
              </>
            }
          >
            <StringGroup
              name="name"
              label={translate('Name')}
              required
              validate={required}
              autoFocus
              disabled={submitting}
            />
            <TextGroup
              name="description"
              label={translate('Description')}
              disabled={submitting}
            />
            <AsyncSelectGroup
              name="project"
              label={translate('Project')}
              description={translate(
                'Limit the infosystem to one project, or leave empty for the whole organization.',
              )}
              placeholder={translate('Whole organization')}
              loadOptions={loadProjects}
              defaultOptions
              getOptionValue={(option) => option.uuid}
              getOptionLabel={(option) => option.name || option.uuid}
              noOptionsMessage={() => translate('No projects found')}
              isClearable
              isDisabled={submitting}
            />
            <StringGroup
              name="external_ref"
              label={translate('External reference')}
              description={translate(
                'Identifier of the system in an external register.',
              )}
              disabled={submitting}
            />
            <SelectGroup
              name="state"
              label={translate('State')}
              options={getStateOptions()}
              simpleValue
              isClearable={false}
              isDisabled={submitting}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
