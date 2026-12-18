import { PlusCircleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { Form, useFormState } from 'react-final-form';
import {
  EnvironmentKindEnum,
  Infosystem,
  InfosystemEnvironment,
  infosystemEnvironmentsClone,
  infosystemEnvironmentsCreate,
  infosystemTemplatesApply,
  infosystemTemplatesList,
  TierEnum,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import { projectAutocomplete } from '@/marketplace/common/autocompletes';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import {
  getKindLabel,
  getKindOptions,
  SYSTEM_QUERY_KEY,
} from '../environments';
import { TemplatePreview } from '../templates/TemplatePreview';
import { getTierOptions } from '../templates/utils';

type Mode = 'empty' | 'copy' | 'template';

interface Values {
  mode: Mode;
  kind: EnvironmentKindEnum;
  name?: string;
  project?: { uuid: string; name?: string } | null;
  source?: string;
  template?: string;
  tier?: TierEnum;
}

const ModeFields: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const { values } = useFormState<Values>({ subscription: { values: true } });
  const templates = useQuery({
    queryKey: ['InfosystemTemplatesPublished'],
    queryFn: () =>
      infosystemTemplatesList({ query: { page_size: 100 } }).then(
        (response) => response.data,
      ),
    enabled: values.mode === 'template',
  });
  const selected = templates.data?.find(
    (template) => template.uuid === values.template,
  );
  const loadProjects = useMemo(
    () => projectAutocomplete(infosystem.customer),
    [infosystem.customer],
  );
  return (
    <>
      <SelectGroup
        name="mode"
        label={translate('Start with')}
        options={[
          { value: 'empty', label: translate('No components') },
          ...(infosystem.environments?.length
            ? [
                {
                  value: 'copy',
                  label: translate('A copy of another environment'),
                },
              ]
            : []),
          { value: 'template', label: translate('A template') },
        ]}
        simpleValue
        isClearable={false}
      />
      {values.mode === 'copy' && (
        <SelectGroup
          name="source"
          label={translate('Copy of')}
          description={translate(
            'Its components and connections are copied as planned ones, sized for the environment, so their cost shows before anything is ordered.',
          )}
          options={(infosystem.environments || []).map((environment) => ({
            value: environment.uuid,
            label: `${environment.name} (${getKindLabel(environment.kind)})`,
          }))}
          simpleValue
          required
          validate={required}
        />
      )}
      {values.mode === 'template' && (
        <>
          <SelectGroup
            name="template"
            label={translate('Template')}
            options={(templates.data || []).map((template) => ({
              value: template.uuid,
              label: template.name,
            }))}
            isLoading={templates.isLoading}
            simpleValue
            required
            validate={required}
          />
          {selected && (
            <div className="mb-5">
              <TemplatePreview template={selected} />
            </div>
          )}
          <SelectGroup
            name="tier"
            label={translate('Size')}
            options={getTierOptions()}
            simpleValue
            isClearable={false}
          />
        </>
      )}
      <SelectGroup
        name="kind"
        label={translate('Environment')}
        options={getKindOptions()}
        simpleValue
        isClearable={false}
      />
      <StringGroup
        name="name"
        label={translate('Name')}
        description={translate('Named after the environment if left empty.')}
      />
      <AsyncSelectGroup
        name="project"
        label={translate('Project')}
        placeholder={translate('Whole organization')}
        loadOptions={loadProjects}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        isClearable
        spaceless
      />
    </>
  );
};

export const AddEnvironmentDialog: FC<{
  resolve: { infosystem: Infosystem; refetch?(): void };
}> = ({ resolve: { infosystem, refetch } }) => {
  const router = useRouter();
  const mutation = useManagedMutation<InfosystemEnvironment, unknown, Values>({
    mutationFn: (values) => {
      const name = values.name || getKindLabel(values.kind);
      const project = values.project?.uuid || null;
      const request =
        values.mode === 'copy'
          ? infosystemEnvironmentsClone({
              path: { uuid: values.source },
              body: { kind: values.kind, name, project },
            })
          : values.mode === 'template'
            ? infosystemTemplatesApply({
                path: { uuid: values.template },
                body: {
                  infosystem: infosystem.uuid,
                  kind: values.kind,
                  tier: values.tier || 'medium',
                  environment_name: name,
                  project,
                },
              })
            : infosystemEnvironmentsCreate({
                body: {
                  infosystem: infosystem.uuid,
                  kind: values.kind,
                  name,
                  project,
                },
              });
      return request.then((response) => response.data);
    },
    successMessage: translate('The environment has been added.'),
    errorMessage: translate('Unable to add the environment.'),
    refetch,
    invalidateQueries: [{ queryKey: [SYSTEM_QUERY_KEY, infosystem.uuid] }],
    onSuccess: (created) => {
      if (created?.uuid) {
        router.stateService.go('infosystem.dashboard', {
          infosystem_uuid: created.uuid,
        });
      }
    },
  });
  const taken = new Set((infosystem.environments || []).map((e) => e.kind));
  const firstFree =
    getKindOptions().find((option) => !taken.has(option.value))?.value ||
    'staging';
  return (
    <Form<Values>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={{
        mode: infosystem.environments?.length ? 'copy' : 'empty',
        kind: firstFree,
        source: infosystem.environments?.[0]?.uuid,
        tier: 'medium',
      }}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Add environment')}
            iconNode={<PlusCircleIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Add')}
                />
              </>
            }
          >
            <ModeFields infosystem={infosystem} />
          </ModalDialog>
        </form>
      )}
    />
  );
};
