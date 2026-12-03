import { PlusCircleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC, useId, useMemo, useState } from 'react';
import { useForm, useFormState } from 'react-final-form';
import {
  Component,
  InfosystemEnvironment,
  infosystemComponentsCreate,
  infosystemDependenciesCreate,
} from 'waldur-js-client';

import {
  BaseButton,
  Card,
  FormField,
  FormLabel,
  FormText,
  Input,
  NativeSelect,
  NoResult,
  ProgressStep,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';
import { Wizard, WizardModal, WizardStepProps } from 'waldur-wizard';

import { formatLocalePercent } from '@/core/formatNumber';
import { required } from '@/core/validators';
import { SelectGroup, StringGroup, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import type { Criticality, DependencyType } from '../create/model';
import { useAllComponents } from '../estimate/EstimateParts';
import { getCriticalityLabel, getTypeLabel } from '../topology/labels';
import { isValidPort, parsePort } from '../topology/ports';
import { DEPENDENCIES_QUERY_KEY, getCycleMessage } from '../topology/queries';
import {
  ComponentFormValues,
  describeSelector,
  formatExpectedRange,
  getKindLabel,
  getKindOptions,
  getRoleLabel,
  getRoleOptions,
  getWindowOptions,
  toComponentPayload,
} from '../utils';

import {
  getKindDescription,
  KindFields,
  validateRange,
} from './ComponentFields';
import { getFormSelector, SelectorPreview } from './SelectorPreview';

/** A connection to add once the component exists. */
interface DraftConnection {
  key: string;
  /** Outgoing: from the new component to the other; incoming: the reverse. */
  direction: 'outgoing' | 'incoming';
  other: string;
  otherName: string;
  port: string;
  type: DependencyType;
  criticality: Criticality;
}

interface ComponentWizardValues extends ComponentFormValues {
  connections?: DraftConnection[];
}

interface OwnProps {
  resolve: {
    infosystem: InfosystemEnvironment;
    refetch?(): void;
  };
}

const getDirectionLabel = (direction: DraftConnection['direction']) =>
  direction === 'outgoing'
    ? translate('From this component')
    : translate('To this component');

const BasicsStep: FC<WizardStepProps> = (props) => {
  const { values } = useFormState<ComponentWizardValues>();
  return (
    <WizardModal {...props}>
      <StringGroup
        name="name"
        label={translate('Name')}
        required
        validate={required}
        autoFocus
      />
      <TextGroup name="description" label={translate('Description')} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        <SelectGroup
          name="role"
          label={translate('Role')}
          options={getRoleOptions()}
          simpleValue
          isClearable={false}
        />
        <SelectGroup
          name="kind"
          label={translate('Kind')}
          options={getKindOptions(true)}
          simpleValue
          isClearable={false}
          description={getKindDescription(values.kind)}
        />
      </div>
    </WizardModal>
  );
};

const ResourcesStep: FC<WizardStepProps> = (props) => {
  const { values } = useFormState<ComponentWizardValues>();
  const infosystem: InfosystemEnvironment = props.data.infosystem;
  return (
    <WizardModal {...props}>
      <KindFields infosystem={infosystem} />
      {values.kind === 'bound' && values.selector_type === 'manual' && (
        <FormText>
          {translate(
            'Resources are bound by hand once the component is added, on its Resources tab.',
          )}
        </FormText>
      )}
      {values.kind === 'bound' && <SelectorPreview infosystem={infosystem} />}
    </WizardModal>
  );
};

const getConnectionColumns = (
  onRemove?: (key: string) => void,
): Column<DraftConnection>[] => [
  {
    title: translate('Direction'),
    render: ({ row }) => <>{getDirectionLabel(row.direction)}</>,
  },
  { title: translate('Component'), render: ({ row }) => <>{row.otherName}</> },
  {
    title: translate('Port'),
    render: ({ row }) => renderFieldOrDash(row.port),
  },
  {
    title: translate('Type'),
    render: ({ row }) => <>{getTypeLabel(row.type)}</>,
  },
  {
    title: translate('Criticality'),
    render: ({ row }) => <>{getCriticalityLabel(row.criticality)}</>,
  },
  ...(onRemove
    ? [
        {
          title: <span className="sr-only">{translate('Actions')}</span>,
          render: ({ row }: { row: DraftConnection }) => (
            <BaseButton
              variant="tertiary"
              size="sm"
              iconNode={<TrashIcon weight="bold" />}
              aria-label={translate('Remove the connection to {name}', {
                name: row.otherName,
              })}
              onClick={() => onRemove(row.key)}
            />
          ),
        },
      ]
    : []),
];

/** Picks one connection to add to the list. */
const ConnectionPicker: FC<{
  components: Component[];
  onAdd(connection: DraftConnection): void;
}> = ({ components, onAdd }) => {
  const id = useId();
  const [direction, setDirection] =
    useState<DraftConnection['direction']>('outgoing');
  const [other, setOther] = useState('');
  const [port, setPort] = useState('');
  const [type, setType] = useState<DependencyType>('depends_on');
  const [criticality, setCriticality] = useState<Criticality>('hard');
  const reason = !other
    ? translate('Choose a component.')
    : !isValidPort(parsePort(port))
      ? translate('The port is a number from 1 to 65535.')
      : undefined;
  return (
    <Card bordered className="gap-4 p-4" data-testid="connection-picker">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
        <FormField controlId={`${id}-direction`}>
          <FormLabel>{translate('Direction')}</FormLabel>
          <NativeSelect
            id={`${id}-direction`}
            value={direction}
            onChange={(event) =>
              setDirection(event.target.value as DraftConnection['direction'])
            }
          >
            <option value="outgoing">{getDirectionLabel('outgoing')}</option>
            <option value="incoming">{getDirectionLabel('incoming')}</option>
          </NativeSelect>
        </FormField>
        <FormField controlId={`${id}-other`}>
          <FormLabel>{translate('Other component')}</FormLabel>
          <NativeSelect
            id={`${id}-other`}
            value={other}
            onChange={(event) => setOther(event.target.value)}
          >
            <option value="">{translate('Select a component')}</option>
            {components.map((component) => (
              <option key={component.uuid} value={component.uuid}>
                {component.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField controlId={`${id}-port`}>
          <FormLabel>{translate('Port')}</FormLabel>
          <Input
            id={`${id}-port`}
            inputMode="numeric"
            value={port}
            onChange={(event) => setPort(event.target.value.trim())}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-x-5">
          <FormField controlId={`${id}-type`}>
            <FormLabel>{translate('Dependency type')}</FormLabel>
            <NativeSelect
              id={`${id}-type`}
              value={type}
              onChange={(event) =>
                setType(event.target.value as DependencyType)
              }
            >
              <option value="depends_on">{getTypeLabel('depends_on')}</option>
              <option value="connects_to">{getTypeLabel('connects_to')}</option>
            </NativeSelect>
          </FormField>
          <FormField controlId={`${id}-criticality`}>
            <FormLabel>{translate('Criticality')}</FormLabel>
            <NativeSelect
              id={`${id}-criticality`}
              value={criticality}
              onChange={(event) =>
                setCriticality(event.target.value as Criticality)
              }
            >
              <option value="hard">{getCriticalityLabel('hard')}</option>
              <option value="soft">{getCriticalityLabel('soft')}</option>
            </NativeSelect>
          </FormField>
        </div>
      </div>
      <div className="flex justify-end">
        <BaseButton
          variant="secondary"
          iconNode={<PlusIcon weight="bold" />}
          label={translate('Add to the list')}
          disabled={Boolean(reason)}
          disabledReason={reason}
          onClick={() => {
            onAdd({
              key: `${direction}-${other}-${port}-${Date.now()}`,
              direction,
              other,
              otherName:
                components.find((component) => component.uuid === other)
                  ?.name || other,
              port,
              type,
              criticality,
            });
            setOther('');
            setPort('');
          }}
        />
      </div>
    </Card>
  );
};

const ConnectionsStep: FC<WizardStepProps> = (props) => {
  const form = useForm<ComponentWizardValues>();
  const { values } = useFormState<ComponentWizardValues>();
  const infosystem: InfosystemEnvironment = props.data.infosystem;
  const components = useAllComponents(infosystem.uuid);
  const connections = values.connections || [];
  const columns = useMemo(
    () =>
      getConnectionColumns((key) =>
        form.change(
          'connections',
          (form.getState().values.connections || []).filter(
            (row) => row.key !== key,
          ),
        ),
      ),
    [form],
  );
  return (
    <WizardModal {...props}>
      <div className="flex flex-col gap-4">
        <FormText>
          {translate(
            'Optional: how the new component depends on the components the infosystem has. They can be added later too, on the Connections tab of the component or on the Topology tab.',
          )}
        </FormText>
        {components.data?.length ? (
          <ConnectionPicker
            components={components.data}
            onAdd={(connection) =>
              form.change('connections', [...connections, connection])
            }
          />
        ) : (
          <NoResult
            title={translate('No other components')}
            message={translate(
              'The infosystem has no other component to connect to yet.',
            )}
            noAction
          />
        )}
        {connections.length > 0 && (
          <SimpleTable<DraftConnection>
            rows={connections}
            columns={columns}
            rowKey="key"
          />
        )}
      </div>
    </WizardModal>
  );
};

/** What decides the resources, in words, for the review. */
const describeResources = (values: ComponentWizardValues) => {
  if (values.kind === 'reference') {
    return values.owner_infosystem?.name
      ? translate('Shared from {infosystem}', {
          infosystem: values.owner_infosystem.name,
        })
      : null;
  }
  if (values.kind === 'external') {
    const declared = toComponentPayload(values).declared as Record<
      string,
      unknown
    >;
    const parts = [];
    if (declared?.availability !== undefined) {
      parts.push(
        translate('Availability: {value}', {
          value: formatLocalePercent(Number(values.availability) / 100, {
            maximumFractionDigits: 3,
          }),
        }),
      );
    }
    if (values.window) {
      parts.push(
        translate('Window: {window}', {
          window:
            getWindowOptions().find((option) => option.value === values.window)
              ?.label || values.window,
        }),
      );
    }
    if (values.jurisdiction) {
      parts.push(
        translate('Jurisdiction: {value}', { value: values.jurisdiction }),
      );
    }
    return parts.length ? parts.join(', ') : translate('Nothing declared');
  }
  if (values.kind === 'planned') {
    return values.offering?.name
      ? translate('Offering: {name}', { name: values.offering.name })
      : null;
  }
  return describeSelector(getFormSelector(values) || undefined, {
    offering: values.offering?.name,
    project: values.project?.name,
  }).join(', ');
};

const ReviewStep: FC<WizardStepProps> = (props) => {
  const { values } = useFormState<ComponentWizardValues>();
  const infosystem: InfosystemEnvironment = props.data.infosystem;
  const connections = values.connections || [];
  const columns = useMemo(() => getConnectionColumns(), []);
  return (
    <WizardModal {...props}>
      <div className="flex flex-col gap-5" data-testid="component-review">
        <PropertyList variant="summary">
          <PropertyItem label={translate('Name')} value={values.name} />
          <PropertyItem
            label={translate('Role')}
            value={values.role ? getRoleLabel(values.role) : null}
          />
          <PropertyItem
            label={translate('Kind')}
            value={getKindLabel(values.kind)}
          />
          <PropertyItem
            label={translate('Description')}
            value={values.description}
          />
          <PropertyItem
            label={translate('Resources from')}
            value={describeResources(values)}
          />
          {values.kind === 'bound' && (
            <PropertyItem
              label={translate('Expected')}
              value={formatExpectedRange(
                values.expected_min === ''
                  ? null
                  : (values.expected_min as number),
                values.expected_max === ''
                  ? null
                  : (values.expected_max as number),
              )}
            />
          )}
        </PropertyList>
        {values.kind === 'bound' && <SelectorPreview infosystem={infosystem} />}
        <section className="flex flex-col gap-2">
          <h5 className="mb-0 text-sm font-semibold">
            {translate('Connections to add')}
          </h5>
          {connections.length ? (
            <SimpleTable<DraftConnection>
              rows={connections}
              columns={columns}
              rowKey="key"
            />
          ) : (
            <p className="mb-0 text-sm text-tertiary">
              {translate('None: they can be added later.')}
            </p>
          )}
        </section>
      </div>
    </WizardModal>
  );
};

const getSteps = (): ProgressStep[] => [
  { key: 'basics', label: translate('Basics'), completed: false },
  { key: 'resources', label: translate('Resources'), completed: false },
  { key: 'connections', label: translate('Connections'), completed: false },
  { key: 'review', label: translate('Review'), completed: false },
];

const wizardForms = [BasicsStep, ResourcesStep, ConnectionsStep, ReviewStep];

/**
 * Adds a component in four steps: what it is, what backs it (with the
 * resources a selector would bind now), how it connects to the other
 * components, and a review. The component is created first, then its
 * connections; a connection that is refused is reported and the rest added.
 */
export const ComponentWizardDialog: FC<OwnProps> = ({
  resolve: { infosystem, refetch },
}) => {
  const { showError } = useNotify();
  const steps = useMemo(getSteps, []);
  const initialValues = useMemo<ComponentWizardValues>(
    () => ({
      name: '',
      role: 'application',
      kind: 'bound',
      selector_type: 'resource',
      connections: [],
    }),
    [],
  );
  const mutation = useManagedMutation<unknown, unknown, ComponentWizardValues>({
    mutationFn: async (values) => {
      const created = await infosystemComponentsCreate({
        body: {
          ...toComponentPayload(values),
          name: values.name,
          environment: infosystem.uuid,
        },
      }).then((response) => response.data);
      for (const connection of values.connections || []) {
        const port = parsePort(connection.port);
        try {
          await infosystemDependenciesCreate({
            body: {
              from_component:
                connection.direction === 'outgoing'
                  ? created.uuid
                  : connection.other,
              to_component:
                connection.direction === 'outgoing'
                  ? connection.other
                  : created.uuid,
              port,
              protocol: port ? 'tcp' : '',
              type: connection.type,
              criticality: connection.criticality,
              confirmed: true,
            },
          });
        } catch (error) {
          showError(
            getCycleMessage(error) ||
              translate('The connection with {name} could not be added.', {
                name: connection.otherName,
              }),
          );
        }
      }
      return created;
    },
    successMessage: translate(
      'Component has been added and its bindings evaluated.',
    ),
    errorMessage: translate('Unable to add component.'),
    refetch,
    // Its connections are on the Topology page.
    invalidateQueries: [
      { queryKey: [DEPENDENCIES_QUERY_KEY, infosystem.uuid] },
    ],
  });
  return (
    <Wizard<ComponentWizardValues>
      title={translate('Add component')}
      subtitle={translate('For {name}', { name: infosystem.name })}
      steps={steps}
      wizardForms={wizardForms}
      initialValues={initialValues}
      validate={validateRange}
      data={{ infosystem }}
      submitLabel={translate('Add component')}
      modalProps={{
        iconNode: <PlusCircleIcon weight="bold" />,
        iconColor: 'success',
      }}
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
    />
  );
};
