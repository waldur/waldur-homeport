import { CalculatorIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import classNames from 'classnames';
import { FC, useEffect, useMemo, useState } from 'react';
import { Form, useFormState } from 'react-final-form';
import {
  customersRetrieve,
  EnvironmentKindEnum,
  InfosystemEnvironment,
  infosystemTemplatesApply,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
  Quote,
  QuoteComponent,
  TierEnum,
} from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  NativeSelect,
  StatCardGrid,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useDebouncedValue,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import {
  organizationAutocomplete,
  projectAutocomplete,
} from '@/marketplace/common/autocompletes';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { useTitle } from '@/navigation/title';
import { renderFieldOrDash } from '@/table/utils';

import { getKindOptions } from '../environments';
import { getRoleLabel } from '../utils';

import { CategoryComponentRef, formatSizing, getTierOptions } from './utils';

interface NamedRef {
  uuid: string;
  name?: string;
}

interface Inputs {
  template?: string;
  customer?: NamedRef | null;
  project?: NamedRef | null;
  tier: TierEnum;
  kind: EnvironmentKindEnum;
}

type Choices = Record<string, string>;

const money = (value?: string | number | null) =>
  value === null || value === undefined ? '—' : defaultCurrency(Number(value));

/** The difference to the cheapest offering of a function, if any. */
const difference = (monthly?: string | null, cheapest?: string | null) => {
  if (!monthly || !cheapest) return '';
  const delta = Number(monthly) - Number(cheapest);
  return delta > 0 ? ` (+${defaultCurrency(delta)})` : '';
};

const OfferingSelect: FC<{
  row: QuoteComponent;
  onChoose(offering: string): void;
}> = ({ row, onChoose }) => {
  if (!row.candidates.length) {
    return (
      <span className="text-sm text-tertiary">
        {translate('No offering in this category can be ordered.')}
      </span>
    );
  }
  return (
    <NativeSelect
      size="sm"
      aria-label={translate('Offering for {name}', { name: row.name })}
      value={row.chosen_offering_uuid || ''}
      onChange={(event) => onChoose(event.target.value)}
    >
      {!row.chosen_offering_uuid && (
        <option value="">{translate('No offering covers the sizing')}</option>
      )}
      {row.candidates.map((candidate) => (
        <option
          key={candidate.offering_uuid}
          value={candidate.offering_uuid}
          disabled={!candidate.fits}
        >
          {candidate.fits
            ? `${candidate.offering_name} · ${candidate.provider_name} · ${candidate.plan_name} · ${money(candidate.monthly)}${difference(candidate.monthly, row.cheapest_monthly)}`
            : `${candidate.offering_name} · ${candidate.provider_name} — ${candidate.problem}`}
        </option>
      ))}
    </NativeSelect>
  );
};

const QuoteTable: FC<{
  quote: Quote;
  categoryComponents: Record<string, CategoryComponentRef[]>;
  onChoose(component: string, offering: string): void;
}> = ({ quote, categoryComponents, onChoose }) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>{translate('Function')}</TableHead>
        <TableHead>{translate('Category')}</TableHead>
        <TableHead>{translate('Sizing')}</TableHead>
        <TableHead>{translate('Count')}</TableHead>
        <TableHead>{translate('Offering')}</TableHead>
        <TableHead className="text-right">{translate('Monthly')}</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {quote.components.map((row) => {
        const chosen = row.candidates.find(
          (candidate) => candidate.offering_uuid === row.chosen_offering_uuid,
        );
        return (
          <TableRow key={row.uuid}>
            <TableCell>
              <div className="font-medium">{row.name}</div>
              <div className="text-sm text-tertiary">
                {getRoleLabel(row.role)}
              </div>
            </TableCell>
            <TableCell>{renderFieldOrDash(row.category_title)}</TableCell>
            <TableCell>
              {formatSizing(
                row.sizing,
                categoryComponents[row.category_uuid || ''],
              )}
            </TableCell>
            <TableCell>{row.count}</TableCell>
            <TableCell>
              <OfferingSelect
                row={row}
                onChoose={(offering) => onChoose(row.uuid, offering)}
              />
              {chosen?.usage_components?.length ? (
                <div className="text-sm text-tertiary">
                  {translate('Plus usage: {components}', {
                    components: chosen.usage_components.join(', '),
                  })}
                </div>
              ) : null}
            </TableCell>
            <TableCell className="text-right">{money(row.monthly)}</TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);

interface CreateValues {
  name: string;
}

const CreateFromQuoteDialog: FC<{
  resolve: { inputs: Inputs; choices: Choices; templateName: string };
}> = ({ resolve: { inputs, choices, templateName } }) => {
  const router = useRouter();
  const mutation = useManagedMutation<
    InfosystemEnvironment,
    unknown,
    CreateValues
  >({
    mutationFn: (values) =>
      infosystemTemplatesApply({
        path: { uuid: inputs.template },
        body: {
          customer: inputs.customer.uuid,
          project: inputs.project?.uuid || null,
          name: values.name,
          tier: inputs.tier,
          kind: inputs.kind,
          choices,
        },
      }).then((response) => response.data),
    successMessage: translate('The infosystem has been created.'),
    errorMessage: translate('Unable to create the infosystem.'),
    onSuccess: (created) => {
      if (created?.uuid) {
        router.stateService.go('infosystem.dashboard', {
          infosystem_uuid: created.uuid,
        });
      }
    },
  });
  return (
    <Form<CreateValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={{ name: templateName }}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Create infosystem')}
            iconNode={<PlusCircleIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Create')}
                />
              </>
            }
          >
            <p className="text-sm text-tertiary">
              {translate(
                'Its functions become planned components on the offerings chosen, with their connections. Nothing is ordered.',
              )}
            </p>
            <StringGroup
              name="name"
              label={translate('Name')}
              required
              validate={required}
              autoFocus
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

const QuotePanel: FC<{ templates: { uuid: string; name: string }[] }> = ({
  templates,
}) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const { openDialog } = useModal();
  const [choices, setChoices] = useState<Choices>({});
  // A choice belongs to the template's components: another template starts
  // from the cheapest offerings again.
  useEffect(() => setChoices({}), [values.template]);

  const request = useMemo(
    () =>
      values.template && values.customer?.uuid
        ? {
            template: values.template,
            customer: values.customer.uuid,
            project: values.project?.uuid || null,
            tier: values.tier,
            kind: values.kind,
            choices,
          }
        : null,
    [
      values.template,
      values.customer?.uuid,
      values.project?.uuid,
      values.tier,
      values.kind,
      choices,
    ],
  );
  const debounced = useDebouncedValue(request, 300);
  const quote = useQuery({
    queryKey: ['InfosystemTemplateQuote', debounced],
    // React Query aborts the previous request when the key changes.
    queryFn: ({ signal }) =>
      infosystemTemplatesQuote({
        path: { uuid: debounced.template },
        body: {
          customer: debounced.customer,
          project: debounced.project,
          tier: debounced.tier,
          kind: debounced.kind,
          choices: debounced.choices,
        },
        signal,
      }).then((response) => response.data),
    enabled: Boolean(debounced),
    placeholderData: keepPreviousData,
  });
  const template = useQuery({
    queryKey: ['InfosystemTemplate', values.template],
    queryFn: () =>
      infosystemTemplatesList({
        query: { page_size: 100 },
      }).then((response) =>
        response.data.find((item) => item.uuid === values.template),
      ),
    enabled: Boolean(values.template),
  });

  if (!request) {
    return (
      <p className="text-tertiary">
        {translate('Choose a template and an organization to see the price.')}
      </p>
    );
  }
  if (quote.isLoading) {
    return <LoadingSpinner />;
  }
  if (quote.error || !quote.data) {
    return <LoadingErred loadData={quote.refetch} />;
  }
  const templateName =
    templates.find((item) => item.uuid === values.template)?.name || '';
  return (
    <div className="flex flex-col gap-5">
      <StatCardGrid
        stats={[
          { label: translate('Monthly'), value: money(quote.data.monthly) },
          { label: translate('Yearly'), value: money(quote.data.yearly) },
        ]}
      />
      {!quote.data.complete && (
        <p className="text-warning">
          {translate(
            'No offering covers some functions: the total leaves them out.',
          )}
        </p>
      )}
      <QuoteTable
        quote={quote.data}
        categoryComponents={template.data?.category_components || {}}
        onChoose={(component, offering) =>
          setChoices((current) => ({ ...current, [component]: offering }))
        }
      />
      <div className="flex justify-end">
        <BaseButton
          variant="primary"
          label={translate('Create infosystem')}
          iconNode={<PlusCircleIcon weight="bold" />}
          onClick={() =>
            openDialog(CreateFromQuoteDialog, {
              resolve: { inputs: values, choices, templateName },
            })
          }
        />
      </div>
    </div>
  );
};

const InputFields: FC<{ templates: { uuid: string; name: string }[] }> = ({
  templates,
}) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
  const loadProjects = useMemo(
    () => projectAutocomplete(values.customer?.uuid),
    [values.customer?.uuid],
  );
  return (
    <div className="grid grid-cols-1 md:grid-cols-5 gap-x-5">
      <SelectGroup
        name="template"
        label={translate('Template')}
        options={templates.map((item) => ({
          value: item.uuid,
          label: item.name,
        }))}
        simpleValue
        isClearable={false}
      />
      <AsyncSelectGroup
        name="customer"
        label={translate('Organization')}
        loadOptions={loadOrganizations}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        isClearable={false}
      />
      <AsyncSelectGroup
        name="project"
        label={translate('Project')}
        placeholder={translate('Any project')}
        loadOptions={loadProjects}
        cacheUniqs={[values.customer?.uuid]}
        defaultOptions={Boolean(values.customer?.uuid)}
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        isClearable
        isDisabled={!values.customer?.uuid}
      />
      <SelectGroup
        name="tier"
        label={translate('Size')}
        options={getTierOptions()}
        simpleValue
        isClearable={false}
      />
      <SelectGroup
        name="kind"
        label={translate('Environment')}
        options={getKindOptions()}
        simpleValue
        isClearable={false}
      />
    </div>
  );
};

/**
 * Prices a typical infosystem for an organization: each function on the
 * offerings that can provide it, one of them chosen per function, and the
 * total. An infosystem starts from the result.
 */
export const TemplateCalculator: FC = () => {
  useTitle(translate('Price calculator'), '', 'browser');
  const { params } = useCurrentStateAndParams();
  const templates = useQuery({
    queryKey: ['InfosystemTemplatesPublished'],
    queryFn: () =>
      infosystemTemplatesList({ query: { page_size: 100 } }).then(
        (response) => response.data,
      ),
  });
  const customer = useQuery({
    queryKey: ['CalculatorCustomer', params.customer],
    queryFn: () =>
      customersRetrieve({
        path: { uuid: params.customer },
        query: { field: ['uuid', 'name'] },
      }).then((response) => response.data),
    enabled: Boolean(params.customer),
  });
  const initialValues = useMemo<Inputs>(
    () => ({
      template: params.template || templates.data?.[0]?.uuid,
      customer: customer.data
        ? { uuid: customer.data.uuid, name: customer.data.name }
        : null,
      tier: 'medium',
      kind: 'production',
    }),
    [params.template, templates.data, customer.data],
  );
  if (templates.isLoading || (params.customer && customer.isLoading)) {
    return <LoadingSpinner />;
  }
  if (templates.error) {
    return <LoadingErred loadData={templates.refetch} />;
  }
  return (
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-5')}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalculatorIcon weight="bold" />
            {translate('Price calculator')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {templates.data?.length ? (
            <Form<Inputs>
              onSubmit={() => undefined}
              initialValues={initialValues}
              render={() => (
                <div className="flex flex-col gap-5">
                  <InputFields templates={templates.data} />
                  <QuotePanel templates={templates.data} />
                </div>
              )}
            />
          ) : (
            <p className="text-tertiary">
              {translate('No templates have been published yet.')}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
