import { LinkIcon } from '@phosphor-icons/react';
import { FC, useId, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  Component,
  InfosystemEnvironment,
  infosystemComponentsBind,
} from 'waldur-js-client';

import { BaseButton, Card } from 'waldur-ui';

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
    infosystem: InfosystemEnvironment;
    component: Component;
    refetch?(): void;
  };
}

const useResourceOptions = (infosystem: InfosystemEnvironment) =>
  useMemo(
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

const useBind = (
  component: Component,
  refetch: (() => void) | undefined,
  closeModal = true,
) =>
  useManagedMutation<unknown, unknown, FormValues>({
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
    closeModal,
  });

const BindFields: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const loadResources = useResourceOptions(infosystem);
  return (
    <>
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
    </>
  );
};

export const BindResourceDialog: FC<OwnProps> = ({
  resolve: { infosystem, component, refetch },
}) => {
  const mutation = useBind(component, refetch);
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
            <BindFields infosystem={infosystem} />
          </ModalDialog>
        </form>
      )}
    />
  );
};

/**
 * The same form in place, for the dialog that edits the component: another
 * dialog would replace it. The form is emptied once the resource is bound.
 */
export const BindResourceForm: FC<{
  infosystem: InfosystemEnvironment;
  component: Component;
  onBound(): void;
  onCancel(): void;
}> = ({ infosystem, component, onBound, onCancel }) => {
  const mutation = useBind(component, onBound, false);
  const titleId = useId();
  return (
    <Form<FormValues>
      onSubmit={async (values, form) => {
        try {
          await mutation.mutateAsync(values);
          form.restart();
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      render={({ handleSubmit, submitting, invalid }) => (
        <Card asChild bordered className="p-4">
          <form
            onSubmit={handleSubmit}
            aria-labelledby={titleId}
            data-testid="bind-resource-form"
          >
            <h5 id={titleId} className="mb-3 text-sm font-semibold">
              {translate('Bind resource')}
            </h5>
            <BindFields infosystem={infosystem} />
            <div className="flex justify-end gap-2">
              <BaseButton
                variant="tertiary"
                label={translate('Cancel')}
                onClick={onCancel}
              />
              <SubmitButton
                submitting={submitting}
                disabled={invalid}
                label={translate('Bind')}
                variant="primary"
              />
            </div>
          </form>
        </Card>
      )}
    />
  );
};
