import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  LinkIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useMemo, useState } from 'react';
import { Form } from 'react-final-form';
import {
  Component,
  Dependency,
  InfosystemEnvironment,
  infosystemComponentsPartialUpdate,
  infosystemComponentsRetrieve,
} from 'waldur-js-client';

import { BaseButton, FormText, Tabs } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import {
  BooleanGroup,
  NumberGroup,
  RadioGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { useAllComponents } from '../estimate/EstimateParts';
import { getBrokenReferenceDescription, SharedFrom } from '../references';
import { ConnectionsTable } from '../topology/ConnectionsTable';
import { DependencyEditor } from '../topology/DependencyDialog';
import { DEPENDENCIES_QUERY_KEY, useDependencies } from '../topology/queries';
import {
  ComponentFormValues,
  getKindLabel,
  getKindOptions,
  getRoleOptions,
  toComponentPayload,
} from '../utils';

import { BindResourceForm } from './BindResourceDialog';
import { ComponentBindingsList } from './ComponentBindingsList';
import {
  getKindDescription,
  KindFields,
  useComponentFormValues,
  validateRange,
} from './ComponentFields';
import { SelectorPreview } from './SelectorPreview';

type TabKey = 'details' | 'resources' | 'connections';

interface OwnProps {
  resolve: {
    infosystem: InfosystemEnvironment;
    component: Component;
    refetch?(): void;
    /** The tab to open on. */
    tab?: TabKey;
  };
}

type EntryPointChoice = 'auto' | 'yes' | 'no';

/**
 * What the availability calculation reads from a component. Not in the SDK
 * yet; the older backend leaves them out, and the defaults are its meaning.
 */
interface ComponentAvailabilityFields {
  required_count?: number;
  critical?: boolean;
  /** Null: derived from the role and the dependencies. */
  entry_point?: boolean | null;
}

interface DetailsValues {
  name: string;
  description?: string;
  role?: Component['role'];
  required_count?: number | string;
  critical?: boolean;
  entry_point?: EntryPointChoice;
}

const toEntryPointChoice = (value?: boolean | null): EntryPointChoice =>
  value === true ? 'yes' : value === false ? 'no' : 'auto';

const fromEntryPointChoice = (choice?: EntryPointChoice) =>
  choice === 'yes' ? true : choice === 'no' ? false : null;

const getEntryPointOptions = () => [
  {
    value: 'auto',
    label: translate('Automatic'),
    description: translate(
      'Web components, else those nothing depends on, start the service.',
    ),
  },
  { value: 'yes', label: translate('Yes') },
  { value: 'no', label: translate('No') },
];

const validateRequiredCount = (value?: number | string) =>
  value === undefined || value === null || value === ''
    ? translate('This field is required.')
    : !Number.isInteger(Number(value)) || Number(value) < 1
      ? translate('At least one copy is required.')
      : undefined;

const SaveRow: FC<{ submitting: boolean; invalid: boolean; label: string }> = ({
  submitting,
  invalid,
  label,
}) => (
  <div className="mt-2 flex justify-end">
    <SubmitButton
      submitting={submitting}
      disabled={invalid}
      label={label}
      variant="primary"
    />
  </div>
);

/** The name, description and role, saved on their own. */
const DetailsTab: FC<{
  component: Component;
  onSaved(component: Component): void;
}> = ({ component, onSaved }) => {
  const mutation = useManagedMutation<Component, unknown, DetailsValues>({
    mutationFn: (values) =>
      infosystemComponentsPartialUpdate({
        path: { uuid: component.uuid },
        body: {
          name: values.name,
          description: values.description || '',
          role: values.role,
          required_count: Number(values.required_count),
          critical: values.critical !== false,
          entry_point: fromEntryPointChoice(values.entry_point),
        } as Parameters<typeof infosystemComponentsPartialUpdate>[0]['body'],
      }).then((response) => response.data),
    successMessage: translate('The details have been saved.'),
    errorMessage: translate('Unable to update component.'),
    closeModal: false,
    onSuccess: onSaved,
  });
  const availability = component as Component & ComponentAvailabilityFields;
  const initialValues = useMemo<DetailsValues>(
    () => ({
      name: component.name,
      description: component.description,
      role: component.role,
      required_count: availability.required_count ?? 1,
      critical: availability.critical ?? true,
      entry_point: toEntryPointChoice(availability.entry_point),
    }),
    [
      component.name,
      component.description,
      component.role,
      availability.required_count,
      availability.critical,
      availability.entry_point,
    ],
  );
  return (
    <Form<DetailsValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid, pristine }) => (
        <form onSubmit={handleSubmit} data-testid="component-details-form">
          <StringGroup
            name="name"
            label={translate('Name')}
            required
            validate={required}
          />
          <TextGroup name="description" label={translate('Description')} />
          <SelectGroup
            name="role"
            label={translate('Role')}
            options={getRoleOptions()}
            simpleValue
            isClearable={false}
          />
          <h5 className="mb-3 mt-2 text-sm font-semibold">
            {translate('Availability')}
          </h5>
          <NumberGroup
            name="required_count"
            label={translate('Required copies')}
            description={translate(
              'How many copies must be up to serve: 2 for a database of 3 nodes that needs a quorum.',
            )}
            min={1}
            step={1}
            required
            validate={validateRequiredCount}
          />
          <BooleanGroup
            name="critical"
            label={translate('Critical to the service')}
            description={translate(
              'Off when the service works without it, only degraded: it then does not lower the availability.',
            )}
          />
          <RadioGroup
            name="entry_point"
            label={translate('Entry point')}
            description={translate(
              'Where users reach the service; the service path starts there.',
            )}
            options={getEntryPointOptions()}
            orientation="horizontal"
          />
          {component.kind === 'reference' ? (
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-secondary">{translate('Shared from')}</span>
              <SharedFrom
                infosystemUuid={component.referenced_environment_uuid}
                infosystemName={component.referenced_environment_name}
                componentName={component.referenced_component_name}
                broken={component.broken}
                showComponent
              />
            </div>
          ) : (
            <FormText className="mb-4">
              {translate(
                'Kind: {kind}. What backs the component is set on the Resources tab.',
                { kind: getKindLabel(component.kind) },
              )}
            </FormText>
          )}
          <SaveRow
            submitting={submitting}
            invalid={invalid || pristine}
            label={translate('Save details')}
          />
        </form>
      )}
    />
  );
};

/** The resource fields of the form values, without name, description and
 * role, which the Details tab saves. */
const toResourcesPayload = (values: ComponentFormValues) => {
  const {
    name: _name,
    description: _description,
    role: _role,
    ...body
  } = toComponentPayload(values);
  return body;
};

const ResourcesForm: FC<{
  infosystem: InfosystemEnvironment;
  component: Component;
  onSaved(component: Component): void;
}> = ({ infosystem, component, onSaved }) => {
  const { initialValues, resolving } = useComponentFormValues(component);
  const mutation = useManagedMutation<Component, unknown, ComponentFormValues>({
    mutationFn: (values) =>
      infosystemComponentsPartialUpdate({
        path: { uuid: component.uuid },
        body: toResourcesPayload(values),
      }).then((response) => response.data),
    successMessage: translate(
      'Component has been updated and its bindings re-evaluated.',
    ),
    errorMessage: translate('Unable to update component.'),
    closeModal: false,
    onSuccess: onSaved,
  });
  if (resolving) return <LoadingSpinner />;
  return (
    <Form<ComponentFormValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      validate={validateRange}
      render={({ handleSubmit, submitting, invalid, pristine, values }) => (
        <form onSubmit={handleSubmit} data-testid="component-resources-form">
          <SelectGroup
            name="kind"
            label={translate('Kind')}
            options={getKindOptions()}
            simpleValue
            isClearable={false}
            description={getKindDescription(values.kind)}
          />
          <KindFields infosystem={infosystem} isEdit />
          {values.kind === 'bound' && (
            <SelectorPreview
              infosystem={infosystem}
              // A component that is not bound yet has no bindings to
              // compare with.
              componentUuid={
                component.kind === 'bound' ? component.uuid : undefined
              }
            />
          )}
          <SaveRow
            submitting={submitting}
            invalid={invalid || pristine}
            label={translate('Save resources')}
          />
        </form>
      )}
    />
  );
};

/**
 * The live bindings of the component, with binding and unbinding by hand,
 * then what decides them: the selector, the plan or the declared values.
 */
const ResourcesTab: FC<{
  infosystem: InfosystemEnvironment;
  component: Component;
  onSaved(component: Component): void;
  onBindingsChanged(): void;
}> = ({ infosystem, component, onSaved, onBindingsChanged }) => {
  const [binding, setBinding] = useState(false);
  if (component.kind === 'reference') {
    // A reference binds nothing: its resources are those of the component
    // it uses, managed in the infosystem that owns it.
    return component.referenced && !component.broken ? (
      <div className="flex flex-col gap-3">
        <FormText>
          {translate(
            'The resources of the component it uses. They are bound and unbound in the infosystem that owns it.',
          )}
        </FormText>
        <ComponentBindingsList
          component={{ ...component, uuid: component.referenced }}
          canManage={false}
        />
      </div>
    ) : (
      <p className="mb-0 text-sm text-tertiary">
        {component.broken
          ? getBrokenReferenceDescription()
          : translate('The infosystem that owns it is not shown to you.')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {component.kind === 'bound' && (
        <section
          className="flex flex-col gap-3"
          aria-label={translate('Bound resources')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h5 className="mb-0 text-sm font-semibold">
              {translate('Bound resources')}
            </h5>
            {!binding && (
              <BaseButton
                variant="secondary"
                size="sm"
                iconNode={<LinkIcon weight="bold" />}
                label={translate('Bind resource')}
                onClick={() => setBinding(true)}
              />
            )}
          </div>
          {binding && (
            <BindResourceForm
              infosystem={infosystem}
              component={component}
              onBound={onBindingsChanged}
              onCancel={() => setBinding(false)}
            />
          )}
          <ComponentBindingsList
            // Remounted after a change, so that the list is read again.
            key={`${component.modified}-${component.live_bindings_count}`}
            component={component}
            canManage
            onChange={onBindingsChanged}
          />
        </section>
      )}
      <ResourcesForm
        // A save changes the component: start from what was saved.
        key={component.modified}
        infosystem={infosystem}
        component={component}
        onSaved={onSaved}
      />
    </div>
  );
};

type Editing =
  { dependency: Dependency } | { from?: string; to?: string; key: string };

/** The component's connections in both directions, edited in place. */
const ConnectionsTab: FC<{
  infosystem: InfosystemEnvironment;
  component: Component;
  rows: Dependency[];
  components: Component[];
  refetch(): void;
}> = ({ infosystem, component, rows, components, refetch }) => {
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);
  return (
    <div className="flex flex-col gap-4">
      {editing &&
        ('dependency' in editing ? (
          <DependencyEditor
            key={editing.dependency.uuid}
            components={components}
            dependency={editing.dependency}
            refetch={refetch}
            onSaved={close}
            onCancel={close}
          />
        ) : (
          <DependencyEditor
            key={editing.key}
            components={components}
            initialFrom={editing.from}
            initialTo={editing.to}
            refetch={refetch}
            onSaved={close}
            onCancel={close}
          />
        ))}
      <ConnectionsTable
        infosystem={infosystem}
        tableId={`-${component.uuid}`}
        rows={rows}
        components={components}
        canManage
        refetch={refetch}
        onEdit={(dependency) => setEditing({ dependency })}
        tableActions={
          <span className="inline-flex flex-wrap gap-2">
            <BaseButton
              variant="secondary"
              size="sm"
              iconNode={<ArrowUpRightIcon weight="bold" />}
              label={translate('Add outgoing')}
              tooltip={translate(
                'A connection from {name} to another component.',
                {
                  name: component.name,
                },
              )}
              onClick={() =>
                setEditing({ from: component.uuid, key: 'outgoing' })
              }
            />
            <BaseButton
              variant="secondary"
              size="sm"
              iconNode={<ArrowDownLeftIcon weight="bold" />}
              label={translate('Add incoming')}
              tooltip={translate(
                'A connection from another component to {name}.',
                {
                  name: component.name,
                },
              )}
              onClick={() =>
                setEditing({ to: component.uuid, key: 'incoming' })
              }
            />
          </span>
        }
      />
    </div>
  );
};

const COMPONENT_QUERY_KEY = 'InfosystemComponent';

/**
 * Edits a component in three tabs, each saved on its own: its details, what
 * backs it (bindings, selector, plan or declared values), and its
 * connections. Its kind stays what it was added as, but for switching
 * between bound, planned and external on the Resources tab.
 */
export const ComponentEditDialog: FC<OwnProps> = ({
  resolve: { infosystem, component: initial, refetch, tab = 'details' },
}) => {
  const queryClient = useQueryClient();
  const componentQuery = useQuery({
    queryKey: [COMPONENT_QUERY_KEY, initial.uuid],
    queryFn: () =>
      infosystemComponentsRetrieve({ path: { uuid: initial.uuid } }).then(
        (response) => response.data,
      ),
    initialData: initial,
  });
  const component = componentQuery.data;
  const components = useAllComponents(infosystem.uuid);
  const dependencies = useDependencies(infosystem.uuid);
  const connections = useMemo(
    () =>
      (dependencies.data || []).filter(
        (row) =>
          !row.dismissed &&
          (row.from_component === component.uuid ||
            row.to_component === component.uuid),
      ),
    [dependencies.data, component.uuid],
  );

  const onSaved = useCallback(
    (saved: Component) => {
      queryClient.setQueryData([COMPONENT_QUERY_KEY, saved.uuid], {
        ...component,
        ...saved,
      });
      refetch?.();
    },
    [queryClient, component, refetch],
  );
  const onBindingsChanged = useCallback(() => {
    componentQuery.refetch();
    refetch?.();
  }, [componentQuery, refetch]);
  const refetchConnections = useCallback(() => {
    refetch?.();
    return queryClient.invalidateQueries({
      queryKey: [DEPENDENCIES_QUERY_KEY, infosystem.uuid],
    });
  }, [queryClient, infosystem.uuid, refetch]);

  return (
    <ModalDialog
      title={translate('Edit component')}
      subtitle={
        <ScopeSubtitle label={translate('Component')} name={component.name} />
      }
      iconNode={<PencilSimpleIcon weight="bold" />}
      iconColor="success"
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <Tabs
        defaultValue={tab}
        mount="visited"
        listProps={{ className: 'mb-4' }}
        items={[
          {
            value: 'details',
            title: translate('Details'),
            content: <DetailsTab component={component} onSaved={onSaved} />,
          },
          {
            value: 'resources',
            title: translate('Resources'),
            count:
              component.kind === 'bound'
                ? (component.live_bindings_count ?? undefined)
                : undefined,
            content: (
              <ResourcesTab
                infosystem={infosystem}
                component={component}
                onSaved={onSaved}
                onBindingsChanged={onBindingsChanged}
              />
            ),
          },
          {
            value: 'connections',
            title: translate('Connections'),
            count: dependencies.isLoading ? undefined : connections.length,
            countLoading: dependencies.isLoading,
            content: (
              <ConnectionsTab
                infosystem={infosystem}
                component={component}
                rows={connections}
                components={components.data || []}
                refetch={refetchConnections}
              />
            ),
          },
        ]}
      />
    </ModalDialog>
  );
};
