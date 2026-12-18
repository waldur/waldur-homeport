import { PlusCircleIcon, PlusIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import arrayMutators from 'final-form-arrays';
import { FC, useMemo } from 'react';
import { Field, useForm, useFormState } from 'react-final-form';
import { FieldArray } from 'react-final-form-arrays';
import {
  Customer,
  EnvironmentKindEnum,
  Infosystem,
  infosystemEnvironmentsCreate,
  infosystemsCreate,
  InfosystemStateEnum,
} from 'waldur-js-client';

import { useNotify } from 'waldur-notifications';
import {
  BaseButton,
  Card,
  FormText,
  PropertyItem,
  PropertyList,
  ProgressStep,
  useModal,
} from 'waldur-ui';
import { Wizard, WizardModal, WizardStepProps } from 'waldur-wizard';

import { required } from '@/core/validators';
import {
  NumberField,
  SelectField,
  SelectGroup,
  StringField,
  StringGroup,
  TextGroup,
} from '@/form';
import { AsyncSelectField } from '@/form/select';
import { translate } from '@/i18n';
import { projectAutocomplete } from '@/marketplace/common/autocompletes';
import { RemovalActionButton } from '@/table/RemovalActionButton';
import { SimpleTable } from '@/table/SimpleTable';
import { renderFieldOrDash } from '@/table/utils';

import { getKindLabel, getKindOptions } from './environments';
import {
  OrganizationField,
  validateAvailabilityTarget,
} from './InfosystemFormFields';
import { getStateOptions } from './utils';

interface NamedRef {
  uuid: string;
  name?: string;
}

export interface EnvironmentRow {
  kind: EnvironmentKindEnum;
  /** Left empty, the environment is named after its kind. */
  name?: string;
  project?: NamedRef | null;
  /** In percent, as the API takes it: 99.9. */
  availability_target?: number | string | null;
}

export interface AddInfosystemValues {
  customer?: NamedRef | null;
  name: string;
  description?: string;
  environments: EnvironmentRow[];
  /** What every new environment starts as. */
  state: InfosystemStateEnum;
}

export const environmentName = (row: EnvironmentRow) =>
  row.name?.trim() || getKindLabel(row.kind);

/** At least one environment, and no two of the same name. */
export const validateEnvironments = (rows?: EnvironmentRow[]) => {
  if (!rows?.length) {
    return translate('Add at least one environment.');
  }
  const names = rows.map((row) => environmentName(row).toLowerCase());
  if (new Set(names).size !== names.length) {
    return translate(
      'Two environments have the same name. Name them apart, or leave out one.',
    );
  }
  return undefined;
};

const getSteps = (): ProgressStep[] => [
  { key: 'infosystem', label: translate('Infosystem'), completed: false },
  { key: 'environments', label: translate('Environments'), completed: false },
  { key: 'review', label: translate('Review'), completed: false },
];

const MODAL_PROPS = {
  iconNode: <PlusCircleIcon weight="bold" />,
  iconColor: 'success' as const,
};

interface StepData {
  /** The organization, when the dialog was opened in one. */
  customerUuid?: string;
}

const useOrganizationUuid = (data: StepData) => {
  const { values } = useFormState<AddInfosystemValues>({
    subscription: { values: true },
  });
  return data.customerUuid || values.customer?.uuid;
};

const InfosystemStep: FC<WizardStepProps> = (props) => {
  const form = useForm<AddInfosystemValues>();
  const data: StepData = props.data;
  return (
    <WizardModal {...props} modalProps={MODAL_PROPS}>
      {!data.customerUuid && (
        <OrganizationField
          disabled={props.submitting}
          // The projects picked belong to the previous organization.
          onChange={() =>
            form.change(
              'environments',
              (form.getState().values.environments || []).map((row) => ({
                ...row,
                project: null,
              })),
            )
          }
        />
      )}
      <StringGroup
        name="name"
        label={translate('Name')}
        description={translate(
          'The service as people know it, such as "Population register".',
        )}
        required
        validate={required}
        autoFocus
      />
      <TextGroup
        name="description"
        label={translate('Description')}
        description={translate('What it does and who relies on it.')}
        spaceless
      />
    </WizardModal>
  );
};

interface RowProps {
  name: string;
  kind?: EnvironmentKindEnum;
  organizationUuid?: string;
  remove(): void;
}

// Cells are module-level components: a column built during render would be a
// new component each time, remounting the inputs and dropping their focus.
const KindCell: FC<{ row: RowProps }> = ({ row }) => (
  <Field name={`${row.name}.kind`}>
    {({ input, meta }) => (
      <SelectField
        input={input}
        meta={meta}
        options={getKindOptions()}
        simpleValue
        isClearable={false}
        aria-label={translate('Environment')}
      />
    )}
  </Field>
);

const NameCell: FC<{ row: RowProps }> = ({ row }) => (
  <Field name={`${row.name}.name`}>
    {({ input, meta }) => (
      <StringField
        input={input}
        meta={meta}
        placeholder={getKindLabel(row.kind)}
        aria-label={translate('Name')}
      />
    )}
  </Field>
);

const ProjectCell: FC<{ row: RowProps }> = ({ row }) => {
  const loadProjects = useMemo(
    () => projectAutocomplete(row.organizationUuid),
    [row.organizationUuid],
  );
  return (
    <Field name={`${row.name}.project`}>
      {({ input, meta }) => (
        <AsyncSelectField
          input={input}
          meta={meta}
          placeholder={translate('Whole organization')}
          loadOptions={loadProjects}
          // The cached pages belong to the organization they were loaded for.
          cacheUniqs={[row.organizationUuid]}
          defaultOptions={Boolean(row.organizationUuid)}
          getOptionValue={(option) => option.uuid}
          getOptionLabel={(option) => option.name || option.uuid}
          noOptionsMessage={() => translate('No projects found')}
          isClearable
          aria-label={translate('Project')}
        />
      )}
    </Field>
  );
};

const TargetCell: FC<{ row: RowProps }> = ({ row }) => (
  <Field
    name={`${row.name}.availability_target`}
    validate={validateAvailabilityTarget}
  >
    {({ input, meta }) => (
      <NumberField
        input={input}
        meta={meta}
        min={0}
        max={100}
        step={0.001}
        placeholder={translate('e.g. 99.9')}
        aria-label={translate('Availability target (%)')}
      />
    )}
  </Field>
);

const RemoveCell: FC<{ row: RowProps }> = ({ row }) => (
  <RemovalActionButton size="md" action={row.remove} />
);

const getColumns = () => [
  {
    title: translate('Environment'),
    headerClassName: 'w-40',
    render: KindCell,
  },
  { title: translate('Name'), render: NameCell },
  { title: translate('Project'), headerClassName: 'w-56', render: ProjectCell },
  {
    title: translate('Availability target (%)'),
    headerClassName: 'w-36',
    render: TargetCell,
  },
  { title: '', headerClassName: 'w-[5px]', render: RemoveCell },
];

const EnvironmentRows: FC<{ organizationUuid?: string }> = ({
  organizationUuid,
}) => {
  const columns = useMemo(getColumns, []);
  return (
    <FieldArray<EnvironmentRow>
      name="environments"
      validate={validateEnvironments}
    >
      {({ fields, meta }) => {
        const kinds = new Set((fields.value || []).map((row) => row.kind));
        const missing = getKindOptions().filter(
          (option) => !kinds.has(option.value),
        );
        return (
          <>
            {fields.length > 0 && (
              <Card variant="table" bordered className="mb-3">
                <SimpleTable<RowProps>
                  rows={fields.map((name, index) => ({
                    name,
                    kind: fields.value[index]?.kind,
                    organizationUuid,
                    remove: () => fields.remove(index),
                  }))}
                  columns={columns}
                />
              </Card>
            )}
            <div className="flex flex-wrap gap-2">
              {missing.map((option) => (
                <BaseButton
                  key={option.value}
                  label={option.label}
                  iconNode={<PlusIcon weight="bold" />}
                  onClick={() => fields.push({ kind: option.value })}
                  variant="tertiary"
                  size="sm"
                />
              ))}
              {!missing.length && (
                <BaseButton
                  label={translate('Another environment')}
                  iconNode={<PlusIcon weight="bold" />}
                  onClick={() => fields.push({ kind: 'test' })}
                  variant="tertiary"
                  size="sm"
                />
              )}
            </div>
            {typeof meta.error === 'string' && (meta.touched || meta.dirty) && (
              <FormText variant="danger" role="alert" className="mt-2">
                {meta.error}
              </FormText>
            )}
          </>
        );
      }}
    </FieldArray>
  );
};

const EnvironmentsStep: FC<WizardStepProps> = (props) => {
  const organizationUuid = useOrganizationUuid(props.data);
  return (
    <WizardModal {...props} modalProps={MODAL_PROPS}>
      <FormText variant="muted" className="mb-4">
        {translate(
          'Add the environments the infosystem runs in. Each gets its own components, costs and protection; a name left empty is the environment kind.',
        )}
      </FormText>
      <EnvironmentRows organizationUuid={organizationUuid} />
    </WizardModal>
  );
};

interface ReviewRow {
  uuid: string;
  row: EnvironmentRow;
}

const getReviewColumns = () => [
  {
    title: translate('Environment'),
    render: ({ row }: { row: ReviewRow }) => getKindLabel(row.row.kind),
  },
  {
    title: translate('Name'),
    render: ({ row }: { row: ReviewRow }) => environmentName(row.row),
  },
  {
    title: translate('Project'),
    render: ({ row }: { row: ReviewRow }) =>
      row.row.project?.name || translate('Whole organization'),
  },
  {
    title: translate('Availability target (%)'),
    render: ({ row }: { row: ReviewRow }) =>
      renderFieldOrDash(
        row.row.availability_target ? `${row.row.availability_target}%` : null,
      ),
  },
];

const ReviewStep: FC<WizardStepProps> = (props) => {
  const { values } = useFormState<AddInfosystemValues>({
    subscription: { values: true },
  });
  const data: StepData = props.data;
  const reviewColumns = useMemo(getReviewColumns, []);
  return (
    <WizardModal {...props} modalProps={MODAL_PROPS}>
      <PropertyList variant="summary" className="mb-4">
        {!data.customerUuid && (
          <PropertyItem
            label={translate('Organization')}
            value={values.customer?.name}
          />
        )}
        <PropertyItem label={translate('Name')} value={values.name} />
        <PropertyItem
          label={translate('Description')}
          value={values.description}
        />
      </PropertyList>
      <Card variant="table" bordered className="mb-5">
        <SimpleTable<ReviewRow>
          rows={(values.environments || []).map((row, index) => ({
            uuid: String(index),
            row,
          }))}
          columns={reviewColumns}
        />
      </Card>
      <SelectGroup
        name="state"
        label={translate('State')}
        description={translate(
          'What the environments start as. Draft keeps them out of the resilience and DR figures until you make them active.',
        )}
        options={getStateOptions()}
        simpleValue
        isClearable={false}
        spaceless
      />
    </WizardModal>
  );
};

const toTarget = (value: EnvironmentRow['availability_target']) =>
  value === undefined || value === null || value === '' ? null : String(value);

interface Created {
  infosystem: Infosystem;
  failed: string[];
}

/**
 * Creates the infosystem, then each environment in it. An environment the
 * API refuses does not undo the rest: the infosystem is kept, and the
 * environments that failed are named so they can be added from its page.
 */
export const createInfosystem = async (
  values: AddInfosystemValues,
  customerUuid: string,
): Promise<Created> => {
  const infosystem = (
    await infosystemsCreate({
      body: {
        name: values.name,
        description: values.description || '',
        customer: customerUuid,
      },
    })
  ).data;
  const failed: string[] = [];
  for (const row of values.environments) {
    const name = environmentName(row);
    try {
      await infosystemEnvironmentsCreate({
        body: {
          infosystem: infosystem.uuid,
          kind: row.kind,
          name,
          project: row.project?.uuid || null,
          state: values.state,
          availability_target: toTarget(row.availability_target),
        },
      });
    } catch {
      failed.push(name);
    }
  }
  return { infosystem, failed };
};

interface OwnProps {
  resolve: {
    /** Left out on the global list: the wizard then asks for one. */
    customer?: Pick<Customer, 'uuid'>;
    refetch?(): void;
  };
}

/**
 * Adds an infosystem with its environments in one go: what it is, the
 * environments it runs in, then a review.
 */
export const AddInfosystemWizard: FC<OwnProps> = ({
  resolve: { customer, refetch },
}) => {
  const router = useRouter();
  const { closeDialog } = useModal();
  const { showSuccess, showError, showErrorResponse } = useNotify();
  const data: StepData = useMemo(
    () => ({ customerUuid: customer?.uuid }),
    [customer?.uuid],
  );
  const initialValues: Partial<AddInfosystemValues> = useMemo(
    () => ({
      name: '',
      environments: [{ kind: 'production' }],
      state: 'draft',
    }),
    [],
  );

  const steps = useMemo(getSteps, []);

  const onSubmit = async (values: AddInfosystemValues) => {
    let created: Created;
    try {
      created = await createInfosystem(
        values,
        customer?.uuid || values.customer?.uuid,
      );
    } catch (error) {
      showErrorResponse(error, translate('Unable to create infosystem.'));
      return;
    }
    refetch?.();
    closeDialog();
    if (created.failed.length) {
      showError(
        translate(
          'The infosystem has been created, but these environments could not be added: {names}. Add them from its Environments page.',
          { names: created.failed.join(', ') },
        ),
      );
      router.stateService.go('infosystem-system.environments', {
        uuid: created.infosystem.uuid,
      });
    } else {
      showSuccess(translate('Infosystem has been created.'));
      router.stateService.go('infosystem-system.dashboard', {
        uuid: created.infosystem.uuid,
      });
    }
  };

  return (
    <Wizard<AddInfosystemValues>
      title={translate('Add infosystem')}
      steps={steps}
      wizardForms={[InfosystemStep, EnvironmentsStep, ReviewStep]}
      initialValues={initialValues}
      mutators={{ ...arrayMutators }}
      data={data}
      submitLabel={translate('Create')}
      onSubmit={onSubmit}
    />
  );
};
