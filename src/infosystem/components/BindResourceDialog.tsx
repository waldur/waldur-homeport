import { LinkIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Component,
  Infosystem,
  infosystemComponentsBind,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { AsyncSelectGroup, StringGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { resourceAutocomplete } from '@/marketplace/common/autocompletes';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';

interface FormValues {
  resource: { uuid: string; name: string } | null;
  scope_kind?: string;
  scope_name?: string;
}

interface OwnProps {
  resolve: {
    infosystem: Infosystem;
    component: Component;
    refetch?(): void;
  };
}

export const BindResourceDialog: FC<OwnProps> = ({
  resolve: { infosystem, component, refetch },
}) => {
  const loadResources = useMemo(
    () =>
      resourceAutocomplete({
        customer_uuid: infosystem.customer,
        project_uuid: infosystem.project || undefined,
        state: ['OK', 'Updating', 'Erred'],
        field: ['uuid', 'name', 'offering_name', 'project_name'],
        o: ['name'],
      }),
    [infosystem.customer, infosystem.project],
  );

  const mutation = useManagedMutation<unknown, unknown, FormValues>({
    mutationFn: (values) =>
      infosystemComponentsBind({
        path: { uuid: component.uuid },
        body: {
          resource: values.resource.uuid,
          scope_kind: values.scope_kind || '',
          scope_name: values.scope_name || '',
        },
      }),
    successMessage: translate('Resource has been bound.'),
    errorMessage: translate('Unable to bind resource.'),
    refetch,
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
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Bind resource')}
            subtitle={
              <ScopeSubtitle
                label={translate('Component')}
                name={component.name}
              />
            }
            iconNode={<LinkIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Bind')}
                  variant="primary"
                />
              </>
            }
          >
            <AsyncSelectGroup
              name="resource"
              label={translate('Resource')}
              description={
                infosystem.project
                  ? translate('Resources of the project {project}.', {
                      project: infosystem.project_name,
                    })
                  : translate('Resources of the organization.')
              }
              loadOptions={loadResources}
              defaultOptions
              getOptionValue={(option) => option.uuid}
              getOptionLabel={(option) =>
                [option.name, option.offering_name, option.project_name]
                  .filter(Boolean)
                  .join(' · ')
              }
              noOptionsMessage={() => translate('No resources found')}
              required
              validate={required}
              isClearable={false}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
              <StringGroup
                name="scope_kind"
                label={translate('Object kind')}
                placeholder={translate('e.g. Deployment')}
                description={translate(
                  'Optional: bind an object inside the resource rather than the whole resource.',
                )}
              />
              <StringGroup
                name="scope_name"
                label={translate('Object name')}
                placeholder={translate('e.g. api')}
              />
            </div>
          </ModalDialog>
        </form>
      )}
    />
  );
};
