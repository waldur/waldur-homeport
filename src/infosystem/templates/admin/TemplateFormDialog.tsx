import {
  PencilSimpleIcon,
  PlusCircleIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import arrayMutators from 'final-form-arrays';
import { FC, useMemo } from 'react';
import { Form, useFormState } from 'react-final-form';
import { FieldArray } from 'react-final-form-arrays';
import {
  CategoryComponent,
  ComponentRoleEnum,
  InfosystemTemplate,
  InfosystemTemplateStateEnum,
  TemplateDependencyTypeEnum,
  infosystemTemplatesCreate,
  infosystemTemplatesUpdate,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  BooleanGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { categoryAutocomplete } from '@/marketplace/common/autocompletes';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { getRoleOptions } from '../../utils';

interface CategoryRef {
  uuid: string;
  title?: string;
  components?: CategoryComponent[];
}

interface ComponentRow {
  name: string;
  description?: string;
  role: ComponentRoleEnum;
  category?: CategoryRef | null;
  offering_type?: string;
  /** "vcpu=4 ram=8 storage=50": amounts by category component type. */
  sizing: string;
  count: number;
  required_count: number;
  critical: boolean;
  entry_point?: boolean;
}

interface DependencyRow {
  from_component: string;
  to_component: string;
  type: TemplateDependencyTypeEnum;
  port?: number | null;
  protocol?: string;
}

export interface TemplateFormValues {
  name: string;
  description?: string;
  state: InfosystemTemplateStateEnum;
  components: ComponentRow[];
  dependencies: DependencyRow[];
}

export const parseSizing = (text: string): Record<string, number> =>
  Object.fromEntries(
    (text || '')
      .split(/[\s,;]+/)
      .map((part) => part.split('='))
      .filter(([key, value]) => key && value && Number(value) > 0)
      .map(([key, value]) => [key.trim(), Math.round(Number(value))]),
  );

export const formatSizingInput = (sizing?: Record<string, number>) =>
  Object.entries(sizing || {})
    .map(([key, value]) => `${key}=${value}`)
    .join(' ');

const validateSizing = (text: string) => {
  if (!text) return undefined;
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  return parts.every((part) => /^[\w-]+=\d+$/.test(part))
    ? undefined
    : translate('Write the sizing as type=amount pairs, such as vcpu=4 ram=8.');
};

const toFormValues = (template?: InfosystemTemplate): TemplateFormValues =>
  template
    ? {
        name: template.name,
        description: template.description,
        state: template.state,
        components: template.components.map((component) => ({
          name: component.name,
          description: component.description,
          role: component.role,
          category: component.category
            ? {
                uuid: component.category,
                title: component.category_title,
                components: (
                  template.category_components?.[component.category] || []
                ).map((item) => ({ ...item }) as CategoryComponent),
              }
            : null,
          offering_type: component.offering_type,
          sizing: formatSizingInput(component.sizing),
          count: component.count,
          required_count: component.required_count,
          critical: component.critical,
          entry_point: component.entry_point,
        })),
        dependencies: template.dependencies.map((dependency) => ({
          from_component: dependency.from_component,
          to_component: dependency.to_component,
          type: dependency.type,
          port: dependency.port,
          protocol: dependency.protocol,
        })),
      }
    : { name: '', state: 'draft', components: [], dependencies: [] };

const toBody = (values: TemplateFormValues) => ({
  name: values.name,
  description: values.description || '',
  state: values.state,
  components: (values.components || []).map((row) => ({
    name: row.name,
    description: row.description || '',
    role: row.role || 'other',
    category: row.category?.uuid || null,
    offering_type: row.offering_type || '',
    sizing: parseSizing(row.sizing),
    count: Number(row.count) || 1,
    required_count: Number(row.required_count) || 1,
    critical: Boolean(row.critical),
    entry_point: row.entry_point ?? null,
  })),
  dependencies_input: (values.dependencies || []).map((row) => ({
    from_component: row.from_component,
    to_component: row.to_component,
    type: row.type || 'depends_on',
    port: row.port ? Number(row.port) : null,
    protocol: row.protocol || '',
  })),
});

const SizingHint: FC<{ category?: CategoryRef | null }> = ({ category }) =>
  category?.components?.length ? (
    <span>
      {translate('Sized in: {types}', {
        types: category.components
          .map(
            (item) =>
              `${item.type} (${item.name}${item.measured_unit ? `, ${item.measured_unit}` : ''})`,
          )
          .join(', '),
      })}
    </span>
  ) : (
    <span>
      {translate(
        'The category has no components: use the offering component types, such as cores, ram, storage.',
      )}
    </span>
  );

const ComponentRows: FC = () => {
  const { values } = useFormState<TemplateFormValues>({
    subscription: { values: true },
  });
  const loadCategories = useMemo(
    () =>
      categoryAutocomplete({ field: ['title', 'uuid', 'url', 'components'] }),
    [],
  );
  return (
    <FieldArray name="components">
      {({ fields }) => (
        <div className="flex flex-col gap-3">
          {fields.map((name, index) => (
            <div
              key={name}
              className="rounded-md border border-secondary p-3"
              data-testid="template-component-row"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5">
                <StringGroup
                  name={`${name}.name`}
                  label={translate('Name')}
                  required
                  validate={required}
                />
                <SelectGroup
                  name={`${name}.role`}
                  label={translate('Role')}
                  options={getRoleOptions()}
                  simpleValue
                  isClearable={false}
                />
                <AsyncSelectGroup
                  name={`${name}.category`}
                  label={translate('Category')}
                  loadOptions={loadCategories}
                  defaultOptions
                  getOptionValue={(option) => option.uuid}
                  getOptionLabel={(option) => option.title || option.uuid}
                  required
                  validate={required}
                />
                <StringGroup
                  name={`${name}.sizing`}
                  label={translate('Sizing')}
                  placeholder="vcpu=4 ram=8 storage=50"
                  validate={validateSizing}
                  description={
                    <SizingHint
                      category={values.components?.[index]?.category}
                    />
                  }
                />
                <NumberGroup
                  name={`${name}.count`}
                  label={translate('Count')}
                  min={1}
                />
                <NumberGroup
                  name={`${name}.required_count`}
                  label={translate('Needed to serve')}
                  min={1}
                />
                <StringGroup
                  name={`${name}.offering_type`}
                  label={translate('Offering type')}
                  description={translate(
                    'Optional: only offerings of this type, such as OpenStack.Instance.',
                  )}
                />
                <BooleanGroup
                  name={`${name}.critical`}
                  label={translate('Critical')}
                />
                <BooleanGroup
                  name={`${name}.entry_point`}
                  label={translate('Entry point')}
                />
              </div>
              <div className="flex justify-end">
                <BaseButton
                  variant="tertiary"
                  size="sm"
                  label={translate('Remove')}
                  iconNode={<TrashIcon weight="bold" />}
                  onClick={() => fields.remove(index)}
                />
              </div>
            </div>
          ))}
          <div>
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Add function')}
              iconNode={<PlusIcon weight="bold" />}
              onClick={() =>
                fields.push({
                  name: '',
                  role: 'application',
                  sizing: '',
                  count: 1,
                  required_count: 1,
                  critical: true,
                })
              }
            />
          </div>
        </div>
      )}
    </FieldArray>
  );
};

const DependencyRows: FC = () => {
  const { values } = useFormState<TemplateFormValues>({
    subscription: { values: true },
  });
  const names = (values.components || [])
    .map((row) => row.name)
    .filter(Boolean)
    .map((value) => ({ value, label: value }));
  return (
    <FieldArray name="dependencies">
      {({ fields }) => (
        <div className="flex flex-col gap-3">
          {fields.map((name, index) => (
            <div
              key={name}
              className="grid grid-cols-1 md:grid-cols-6 gap-x-5 items-end"
            >
              <SelectGroup
                name={`${name}.from_component`}
                label={translate('From')}
                options={names}
                simpleValue
                required
                validate={required}
              />
              <SelectGroup
                name={`${name}.to_component`}
                label={translate('To')}
                options={names}
                simpleValue
                required
                validate={required}
              />
              <SelectGroup
                name={`${name}.type`}
                label={translate('Type')}
                options={[
                  { value: 'depends_on', label: translate('Depends on') },
                  { value: 'connects_to', label: translate('Connects to') },
                ]}
                simpleValue
                isClearable={false}
              />
              <NumberGroup
                name={`${name}.port`}
                label={translate('Port')}
                min={1}
                max={65535}
              />
              <StringGroup
                name={`${name}.protocol`}
                label={translate('Protocol')}
              />
              <BaseButton
                variant="tertiary"
                size="sm"
                label={translate('Remove')}
                iconNode={<TrashIcon weight="bold" />}
                onClick={() => fields.remove(index)}
                className="mb-5"
              />
            </div>
          ))}
          <div>
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Add connection')}
              iconNode={<PlusIcon weight="bold" />}
              onClick={() =>
                fields.push({ type: 'depends_on', protocol: 'tcp' })
              }
            />
          </div>
        </div>
      )}
    </FieldArray>
  );
};

/** Create or edit a template: its functions and their connections. */
export const TemplateFormDialog: FC<{
  resolve: { template?: InfosystemTemplate; refetch?(): void };
}> = ({ resolve: { template, refetch } }) => {
  const isEdit = Boolean(template?.uuid);
  const initialValues = useMemo(() => toFormValues(template), [template]);
  const mutation = useManagedMutation<unknown, unknown, TemplateFormValues>({
    mutationFn: (values) =>
      isEdit
        ? infosystemTemplatesUpdate({
            path: { uuid: template.uuid },
            body: toBody(values),
          })
        : infosystemTemplatesCreate({ body: toBody(values) }),
    successMessage: isEdit
      ? translate('The template has been updated.')
      : translate('The template has been created.'),
    errorMessage: isEdit
      ? translate('Unable to update the template.')
      : translate('Unable to create the template.'),
    refetch,
  });
  return (
    <Form<TemplateFormValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      mutators={{ ...arrayMutators }}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit ? translate('Edit template') : translate('Add template')
            }
            iconNode={
              isEdit ? (
                <PencilSimpleIcon weight="bold" />
              ) : (
                <PlusCircleIcon weight="bold" />
              )
            }
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={isEdit ? translate('Save') : translate('Create')}
                />
              </>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
              <StringGroup
                name="name"
                label={translate('Name')}
                required
                validate={required}
              />
              <SelectGroup
                name="state"
                label={translate('State')}
                description={translate(
                  'Only published templates are offered to organizations.',
                )}
                options={[
                  { value: 'draft', label: translate('Draft') },
                  { value: 'published', label: translate('Published') },
                ]}
                simpleValue
                isClearable={false}
              />
            </div>
            <TextGroup name="description" label={translate('Description')} />
            <h4 className="mt-5 mb-3">{translate('Functions')}</h4>
            <ComponentRows />
            <h4 className="mt-5 mb-3">{translate('Connections')}</h4>
            <DependencyRows />
          </ModalDialog>
        </form>
      )}
    />
  );
};
