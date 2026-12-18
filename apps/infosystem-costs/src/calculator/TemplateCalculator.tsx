import {
  CalculatorIcon,
  CubeIcon,
  DesktopTowerIcon,
  FilePdfIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
} from '@phosphor-icons/react';
import {
  keepPreviousData,
  QueryObserverResult,
  useQueries,
  useQuery,
} from '@tanstack/react-query';
import { FC, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import {
  AsyncSelectGroup,
  required,
  StringGroup,
  SubmitButton,
} from 'waldur-form';
import { formatDate, formatISODate, translate } from 'waldur-i18n-runtime';
import {
  CategoryComponentRef,
  formatSizing,
  getEnvironmentKindLabel as getKindLabel,
  getRoleLabel,
  getTierOptions,
  LoadingErred,
  TemplatePreview,
} from 'waldur-infosystem';
import {
  customersRetrieve,
  DraftComponentRequest,
  InfosystemEnvironment,
  InfosystemTemplate,
  infosystemTemplatesApply,
  infosystemTemplatesCostPlanPdf,
  infosystemTemplatesDraftApply,
  infosystemTemplatesDraftCostPlanPdf,
  infosystemTemplatesDraftQuote,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
  infosystemTemplatesPlatformsList,
  infosystemTemplatesServiceOfferingsList,
  infosystemTemplatesServiceQuote,
  Platform,
  Quote,
  QuoteComponent,
  ServiceItemRequest,
  ServiceQuote,
  TierEnum,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import { Column, renderFieldOrDash, Table, useRowsTable } from 'waldur-table';
import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  CloseDialogButton,
  cn,
  LoadingSpinner,
  ModalDialog,
  NativeSelect,
  RadioGroup,
  saveFile,
  StatCardGrid,
  useDebouncedValue,
  useModal,
} from 'waldur-ui';

import { SizedCategory, useSizedCategories } from '../categories';
import { environmentUrl } from '../links';
import { useRoute } from '../router';
import { defaultCurrency } from '../runtime';

import { organizationAutocomplete, projectAutocomplete } from './autocompletes';
import {
  chosenOfferings,
  costPlanRows,
  fileSlug,
  Excluded,
  excludedByEnvironment,
  excludedKey,
  isIncluded,
  PhaseCell,
  phaseCell,
  phaseMonthly,
  Quotes,
} from './costPlan';
import {
  CUSTOM,
  DraftFunction,
  draftFromTemplate,
  draftRequest,
  getFunctionProblem,
  newFunction,
} from './draft';
import {
  defaultEnvironments,
  environmentRequest,
  isReference,
  PlanEnvironment,
  PRODUCTION_KEY,
} from './environments';
import { describeEnvironment, EnvironmentsEditor } from './EnvironmentsEditor';
import { FunctionsEditor } from './FunctionsEditor';
import { ServiceItem, ServicesEditor, servicesRequest } from './ServicesEditor';
import { ChoiceCard, TemplateGallery } from './TemplateGallery';

interface NamedRef {
  uuid: string;
  name?: string;
}

type Pricing = 'list' | 'organization';

interface Inputs {
  /** The category of the runtime platform the compute functions run on. */
  platform?: string | null;
  template?: string;
  tier: TierEnum;
  /** List prices, or those of the organization named. */
  pricing: Pricing;
  customer?: NamedRef | null;
  project?: NamedRef | null;
}

/** The organization prices are asked for, if its prices are chosen. */
const pricedCustomer = (values: Inputs) =>
  (values.pricing === 'organization' && values.customer?.uuid) || null;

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

const NOT_AVAILABLE = () => translate('Not available');

interface QuoteRequest {
  /** The published template priced; unused for a draft. */
  template: string;
  /** The functions of a draft, priced instead of a template's. */
  components: DraftComponentRequest[] | null;
  /** Null for list prices: no organization's plans. */
  customer: string | null;
  project: string | null;
  tier: TierEnum;
  choices: Choices;
  platform: string | null;
}

/** An environment's quote: the template priced at its sizing and count. */
const quoteOptions = (
  request: QuoteRequest | null,
  environment: PlanEnvironment,
) => ({
  queryKey: [
    'InfosystemTemplateQuote',
    environment.kind,
    environmentRequest(environment),
    request,
  ],
  // React Query aborts the previous request when the key changes.
  queryFn: ({ signal }: { signal: AbortSignal }) => {
    const body = {
      customer: request.customer,
      project: request.project,
      tier: request.tier,
      kind: environment.kind,
      choices: request.choices,
      platform: request.platform,
      ...environmentRequest(environment),
    };
    return (
      request.components
        ? infosystemTemplatesDraftQuote({
            body: { ...body, components: request.components },
            signal,
          })
        : infosystemTemplatesQuote({
            path: { uuid: request.template },
            body,
            signal,
          })
    ).then((response) => response.data);
  },
  enabled: Boolean(request),
  placeholderData: keepPreviousData,
});

/** The quotes of all environments, read together. */
const combineQuotes = (results: QueryObserverResult<Quote>[]) => ({
  data: results.map((result) => result.data),
  updating: results.some((result) => result.isPlaceholderData),
  loading: results.some((result) => result.isLoading),
  error: results.find((result) => result.error)?.error,
  refetch: () => results.forEach((result) => result.refetch()),
});

const PhaseCellView: FC<{
  name: string;
  environment: string;
  cell: PhaseCell;
  /** The function's sizing and count in this environment. */
  sizing: string;
  included: boolean;
  onToggle(included: boolean): void;
}> = ({ name, environment, cell, sizing, included, onToggle }) => (
  <div className="flex items-start gap-2">
    <Checkbox
      checked={included}
      onCheckedChange={onToggle}
      aria-label={translate('Include {name} in {phase}', {
        name,
        phase: environment,
      })}
    />
    <div className="flex flex-col">
      {cell.monthly === null ? (
        <span className="text-sm text-danger" title={cell.problem || undefined}>
          {cell.problem
            ? translate('Not available: {reason}', { reason: cell.problem })
            : NOT_AVAILABLE()}
        </span>
      ) : (
        <span
          className={cn(
            'text-sm',
            included ? 'text-primary' : 'text-quaternary line-through',
          )}
        >
          {translate('{price} / month', { price: money(cell.monthly) })}
        </span>
      )}
      {sizing && <span className="text-xs text-tertiary">{sizing}</span>}
    </div>
  </div>
);

/** Why no offering of a function's category can be ordered, if none can. */
const getBlockedReason = (row: QuoteComponent) =>
  row.candidates.some((candidate) => candidate.fits)
    ? null
    : row.candidates.find((candidate) => candidate.problem)?.problem ||
      translate('No offering in this category can be ordered.');

const ResourcesTable: FC<{
  environments: PlanEnvironment[];
  quotes: Quotes;
  chosen: Record<string, string>;
  excluded: Excluded;
  sizingText(row: QuoteComponent): string;
  onChoose(component: string, offering: string): void;
  onToggle(environment: string, component: string, included: boolean): void;
  /** The cost plan as the export writes it: a header, then its rows. */
  exportRows(): string[][];
  actions: ReactNode;
}> = ({
  environments,
  quotes,
  chosen,
  excluded,
  sizingText,
  onChoose,
  onToggle,
  exportRows,
  actions,
}) => {
  const rows = quotes[PRODUCTION_KEY].components;
  // The page passes new handlers on every render; the columns read the
  // latest through a ref, so they are not rebuilt (and their cells
  // remounted, a select losing focus) each time.
  const handlers = useRef({ onChoose, onToggle, exportRows, sizingText });
  handlers.current = { onChoose, onToggle, exportRows, sizingText };
  // The table keeps its export options from its first render, so they read
  // the current choices through the ref too.
  const tableProps = useRowsTable<QuoteComponent>(
    'InfosystemCalculatorResources',
    rows,
    rows,
    {
      exportTitle: translate('Cost plan'),
      exportFields: () => handlers.current.exportRows()[0],
      exportData: () => handlers.current.exportRows().slice(1),
    },
  );
  // Rebuilt only when a choice or an exclusion changes, so a cell is not
  // remounted on every render of the page.
  const columns = useMemo<Column<QuoteComponent>[]>(
    () => [
      {
        title: translate('Function'),
        render: ({ row }) => (
          <div>
            <div className="font-medium">{row.name}</div>
            <div className="text-sm text-tertiary">
              {getRoleLabel(row.role)}
              {row.category_title ? ` · ${row.category_title}` : ''}
            </div>
          </div>
        ),
      },
      {
        title: translate('Offering'),
        render: ({ row }) => {
          const reason = getBlockedReason(row);
          const chosenCandidate = row.candidates.find(
            (candidate) => candidate.offering_uuid === chosen[row.uuid],
          );
          return (
            <div>
              {reason ? (
                <span className="text-sm text-danger">
                  {translate('Not allowed: {reason}', { reason })}
                </span>
              ) : (
                <OfferingSelect
                  row={row}
                  onChoose={(offering) =>
                    handlers.current.onChoose(row.uuid, offering)
                  }
                />
              )}
              {chosenCandidate?.usage_components?.length ? (
                <div className="text-sm text-tertiary">
                  {translate('Plus usage: {components}', {
                    components: chosenCandidate.usage_components.join(', '),
                  })}
                </div>
              ) : null}
            </div>
          );
        },
      },
      ...environments.map((environment): Column<QuoteComponent> => ({
        title: environment.name || getKindLabel(environment.kind),
        render: ({ row }) => {
          if (getBlockedReason(row)) return renderFieldOrDash(null);
          const own = quotes[environment.key]?.components.find(
            (item) => item.uuid === row.uuid,
          );
          return (
            <PhaseCellView
              name={row.name}
              environment={environment.name}
              cell={phaseCell(own, chosen[row.uuid])}
              sizing={own ? handlers.current.sizingText(own) : ''}
              included={isIncluded(excluded, environment.key, row.uuid)}
              onToggle={(included) =>
                handlers.current.onToggle(environment.key, row.uuid, included)
              }
            />
          );
        },
      })),
    ],
    [environments, quotes, chosen, excluded],
  );
  return (
    <Table<QuoteComponent>
      {...tableProps}
      columns={columns}
      rowKey="uuid"
      title={translate('Resources from the marketplace')}
      verboseName={translate('functions')}
      hasQuery={false}
      hasPagination={false}
      placeholderHasRetry={false}
      rowVariant={({ row }) => (getBlockedReason(row) ? 'danger' : undefined)}
      enableExport
      tableActions={actions}
    />
  );
};

interface CreateValues {
  name: string;
}

const CreateFromQuoteDialog: FC<{
  resolve: {
    inputs: Inputs;
    choices: Choices;
    templateName: string;
    /** The environments to create, production first. */
    environments: PlanEnvironment[];
    components: DraftComponentRequest[] | null;
    /** Whether services were priced beside it. */
    ordersServices: boolean;
  };
}> = ({
  resolve: {
    inputs,
    choices,
    templateName,
    environments,
    components,
    ordersServices,
  },
}) => {
  const { showErrorResponse } = useNotify();
  const apply = (environment: PlanEnvironment, extra: object) => {
    const body = {
      project: inputs.project?.uuid || null,
      tier: inputs.tier,
      kind: environment.kind,
      choices,
      platform: inputs.platform || null,
      environment_name: environment.name,
      ...environmentRequest(environment),
      ...extra,
    };
    return (
      components
        ? infosystemTemplatesDraftApply({ body: { ...body, components } })
        : infosystemTemplatesApply({ path: { uuid: inputs.template }, body })
    ).then((response) => response.data);
  };
  const [production, ...others] = environments;
  const mutation = useManagedMutation<
    InfosystemEnvironment,
    unknown,
    CreateValues
  >({
    mutationFn: async (values) => {
      const created = await apply(production, {
        customer: inputs.customer.uuid,
        name: values.name,
      });
      // The other environments join the new infosystem as environments of
      // their own; one that fails does not undo the others.
      for (const environment of others) {
        try {
          await apply(environment, { infosystem: created.infosystem });
        } catch (error) {
          showErrorResponse(
            error,
            translate('Unable to add the {phase} environment.', {
              phase: environment.name,
            }),
          );
        }
      }
      return created;
    },
    successMessage: translate('The infosystem has been created.'),
    errorMessage: translate('Unable to create the infosystem.'),
    onSuccess: (created) => {
      // The new infosystem is managed in the portal.
      if (created?.uuid) {
        window.location.href = environmentUrl(created.uuid);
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
              {components
                ? translate(
                    'Its functions become planned components on the offerings chosen. Nothing is ordered.',
                  )
                : translate(
                    'Its functions become planned components on the offerings chosen, with their connections. Nothing is ordered.',
                  )}
            </p>
            {ordersServices && (
              <p className="text-sm text-tertiary">
                {translate(
                  'The services are not part of it: order them from the marketplace.',
                )}
              </p>
            )}
            <p className="text-sm text-tertiary">
              {translate('Environments: {environments}.', {
                environments: environments
                  .map((environment) => environment.name)
                  .join(', '),
              })}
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

/** Whose prices the calculator shows: list prices, or an organization's. */
const PricingFields: FC = () => {
  const form = useForm<Inputs>();
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
  const loadProjects = useMemo(
    () => projectAutocomplete(values.customer?.uuid),
    [values.customer?.uuid],
  );
  return (
    <div className="flex flex-col gap-3">
      <RadioGroup<Pricing>
        aria-label={translate('Prices')}
        orientation="horizontal"
        value={values.pricing}
        onValueChange={(value) => form.change('pricing', value)}
        options={[
          {
            value: 'list',
            label: translate('List prices'),
            description: translate(
              "The plans' prices, of the offerings every organization may order.",
            ),
          },
          {
            value: 'organization',
            label: translate("An organization's prices"),
            description: translate(
              'Only the plans the organization may order. Needed to create the infosystem.',
            ),
          },
        ]}
      />
      {values.pricing === 'organization' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
          <AsyncSelectGroup
            name="customer"
            label={translate('Organization')}
            placeholder={translate('Choose an organization')}
            loadOptions={loadOrganizations}
            defaultOptions
            getOptionValue={(option) => option.uuid}
            getOptionLabel={(option) => option.name || option.uuid}
            isClearable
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
        </div>
      )}
    </div>
  );
};

const QuotePanel: FC<{
  templates: InfosystemTemplate[];
  categories: SizedCategory[];
  /** The draft's functions that can be priced; null for a template. */
  components: DraftComponentRequest[] | null;
  environments: PlanEnvironment[];
  /** The services priced beside it, and their prices. */
  services: ServiceItemRequest[];
  serviceQuote?: ServiceQuote;
}> = ({
  templates,
  categories,
  components,
  environments,
  services,
  serviceQuote,
}) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const { showErrorResponse } = useNotify();
  const [exporting, setExporting] = useState(false);
  const { openDialog } = useModal();
  const [choices, setChoices] = useState<Choices>({});
  const [excluded, setExcluded] = useState<Excluded>({});
  const isDraft = values.template === CUSTOM;
  const customer = pricedCustomer(values);
  // A choice belongs to the template's components: another template starts
  // from the cheapest offerings again, with every function in every
  // environment. A draft made from a template keeps its functions' uuids,
  // and with them its choices.
  useEffect(() => {
    if (values.template !== CUSTOM) {
      setChoices({});
      setExcluded({});
    }
  }, [values.template]);

  const request = useMemo<QuoteRequest | null>(
    () =>
      values.template && (!isDraft || components?.length)
        ? {
            template: values.template,
            components: isDraft ? components : null,
            customer,
            // A project is priced only with its organization.
            project: (customer && values.project?.uuid) || null,
            tier: values.tier,
            choices,
            platform: values.platform || null,
          }
        : null,
    [
      values.template,
      isDraft,
      components,
      customer,
      values.project?.uuid,
      values.tier,
      choices,
      values.platform,
    ],
  );
  // A draft changes with every keystroke in its editor, and so do the
  // environments: they wait a little.
  const debounced = useDebouncedValue(request, isDraft ? 600 : 300);
  const debouncedEnvironments = useDebouncedValue(environments, 400);
  const results = useQueries({
    queries: debouncedEnvironments.map((environment) =>
      quoteOptions(debounced, environment),
    ),
    combine: combineQuotes,
  });
  const quotes = useMemo<Quotes>(
    () =>
      Object.fromEntries(
        debouncedEnvironments.map((environment, index) => [
          environment.key,
          results.data[index],
        ]),
      ),
    [debouncedEnvironments, results.data],
  );
  const production = quotes[PRODUCTION_KEY];
  const template = useQuery({
    queryKey: ['InfosystemTemplate', values.template],
    queryFn: () =>
      infosystemTemplatesList({
        query: { page_size: 100 },
      }).then((response) =>
        response.data.find((item) => item.uuid === values.template),
      ),
    enabled: Boolean(values.template) && !isDraft,
  });
  const chosen = useMemo(() => chosenOfferings(production), [production]);
  const monthly = useMemo(
    () =>
      Object.fromEntries(
        debouncedEnvironments.map((environment) => [
          environment.key,
          phaseMonthly(
            environment.key,
            quotes[environment.key],
            chosen,
            excluded,
          ),
        ]),
      ),
    [debouncedEnvironments, quotes, chosen, excluded],
  );

  const pricing = (
    <section className="flex flex-col gap-3">
      <h5 className="mb-0">{translate('Prices')}</h5>
      <PricingFields />
    </section>
  );
  if (!request) {
    return (
      <>
        {pricing}
        <p className="text-tertiary">
          {isDraft
            ? translate(
                'Name a function and choose its category to see the price.',
              )
            : translate('Choose a template to see the price.')}
        </p>
      </>
    );
  }
  if (results.error) {
    return (
      <>
        {pricing}
        <LoadingErred loadData={results.refetch} />
      </>
    );
  }
  if (!production || debouncedEnvironments.some((e) => !quotes[e.key])) {
    return (
      <>
        {pricing}
        <LoadingSpinner />
      </>
    );
  }
  const templateName = isDraft
    ? translate('Custom')
    : templates.find((item) => item.uuid === values.template)?.name || '';
  const categoryComponents: Record<string, CategoryComponentRef[]> = isDraft
    ? Object.fromEntries(
        categories.map((category) => [
          category.uuid,
          category.components.map((component) => ({
            type: component.type,
            name: component.name,
            measured_unit: component.measured_unit || '',
          })),
        ]),
      )
    : template.data?.category_components || {};
  // The prices on screen are for other inputs while new ones are asked for.
  const updating =
    debounced !== request ||
    debouncedEnvironments !== environments ||
    results.updating;
  const sizingText = (row: QuoteComponent) => {
    const text = formatSizing(
      row.sizing,
      categoryComponents[row.category_uuid || ''],
    );
    return row.count > 1 ? `${row.count} × ${text}` : text;
  };
  const running = debouncedEnvironments
    .filter(isReference)
    .map((environment) => environment.key);
  const exportRows = () => [
    ...costPlanRows({
      production,
      quotes,
      environments: debouncedEnvironments,
      running,
      excluded,
      sizingText,
      labels: {
        function: translate('Function'),
        sizing: translate('Sizing'),
        offering: translate('Offering'),
        provider: translate('Provider'),
        plan: translate('Plan'),
        included: translate('included'),
        monthly: translate('per month'),
        notAvailable: NOT_AVAILABLE(),
        phaseTotal: translate('per month'),
        productionYearly: translate('Production running cost per year'),
      },
    }),
    ...(serviceQuote?.services.length
      ? [
          [],
          [
            translate('Service'),
            translate('Plan'),
            translate('per month'),
            translate('once'),
          ],
          ...serviceQuote.services.map((item) => [
            item.offering_name,
            item.plan_name,
            Number(item.monthly).toFixed(2),
            Number(item.one_time).toFixed(2),
          ]),
        ]
      : []),
  ];
  const exportPdf = async () => {
    setExporting(true);
    try {
      const body = {
        customer: request.customer,
        project: request.project,
        tier: request.tier,
        choices: request.choices,
        platform: request.platform,
        services,
        excluded: excludedByEnvironment(
          excluded,
          debouncedEnvironments.map((environment) => environment.key),
        ),
        environments: debouncedEnvironments.map((environment) => ({
          key: environment.key,
          name: environment.name,
          kind: environment.kind,
          ...environmentRequest(environment),
        })),
      };
      const response = await (request.components
        ? infosystemTemplatesDraftCostPlanPdf({
            body: { ...body, components: request.components },
            parseAs: 'blob',
          })
        : infosystemTemplatesCostPlanPdf({
            path: { uuid: request.template },
            body,
            parseAs: 'blob',
          }));
      saveFile(
        response.data as Blob,
        `${fileSlug(templateName)}-cost-plan-${formatISODate(new Date())}.pdf`,
      );
    } catch (error) {
      showErrorResponse(error, translate('Unable to export the cost plan.'));
    } finally {
      setExporting(false);
    }
  };
  // Production first, then every other environment that runs anything.
  const created = [
    ...debouncedEnvironments.filter(isReference),
    ...debouncedEnvironments.filter(
      (environment) =>
        !isReference(environment) &&
        production.components.some((row) =>
          isIncluded(excluded, environment.key, row.uuid),
        ),
    ),
  ];
  const productionMonthly = running.reduce(
    (sum, key) => sum + (monthly[key] ?? 0),
    0,
  );
  const servicesMonthly = Number(serviceQuote?.monthly || 0);
  const servicesOnce = Number(serviceQuote?.one_time || 0);
  return (
    <>
      {pricing}
      <div
        aria-busy={updating}
        className={cn('flex flex-col gap-5', updating && 'opacity-60')}
      >
        {updating && (
          <p className="mb-0 text-sm text-tertiary" role="status">
            {translate('Updating prices…')}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <StatCardGrid
            stats={debouncedEnvironments
              .map((environment) => ({
                label: environment.name || getKindLabel(environment.kind),
                value: translate('{price} / month', {
                  price: money(monthly[environment.key]),
                }),
                footer: isReference(environment)
                  ? translate('{price} per year', {
                      price: money(productionMonthly * 12),
                    })
                  : describeEnvironment(environment),
              }))
              .concat(
                services.length
                  ? [
                      {
                        label: translate('Services'),
                        value: translate('{price} / month', {
                          price: money(servicesMonthly),
                        }),
                        footer: translate('plus {price} once', {
                          price: money(servicesOnce),
                        }),
                      },
                    ]
                  : [],
              )}
          />
          {services.length > 0 && (
            <p className="mb-0 font-medium">
              {translate(
                'After go-live, production and services cost {monthly} a month, {yearly} a year, plus {once} once.',
                {
                  monthly: money(productionMonthly + servicesMonthly),
                  yearly: money((productionMonthly + servicesMonthly) * 12),
                  once: money(servicesOnce),
                },
              )}
            </p>
          )}
          <p className="mb-0 text-sm text-tertiary">
            {request.customer
              ? translate(
                  "The plans' prices as of {date}, net (excluding VAT) and before the organization's discounts and credit.",
                  { date: formatDate(new Date()) },
                )
              : translate('List prices as of {date}, net (excluding VAT).', {
                  date: formatDate(new Date()),
                })}
          </p>
        </div>
        {!production.complete && (
          <p className="text-warning">
            {translate(
              'No offering covers some functions: the totals leave them out.',
            )}
          </p>
        )}
        <ResourcesTable
          environments={debouncedEnvironments}
          quotes={quotes}
          chosen={chosen}
          excluded={excluded}
          sizingText={sizingText}
          onChoose={(component, offering) =>
            setChoices((current) => ({ ...current, [component]: offering }))
          }
          onToggle={(environment, component, included) =>
            setExcluded((current) => ({
              ...current,
              [excludedKey(environment, component)]: !included,
            }))
          }
          exportRows={exportRows}
          actions={
            <div className="flex flex-wrap gap-2">
              <BaseButton
                variant="tertiary"
                label={translate('Cost plan PDF')}
                iconNode={<FilePdfIcon weight="bold" />}
                onClick={exportPdf}
                pending={exporting}
              />
            </div>
          }
        />
        <div className="flex justify-end">
          <BaseButton
            variant="primary"
            label={translate('Create infosystem')}
            iconNode={<PlusCircleIcon weight="bold" />}
            disabled={!customer}
            tooltip={
              customer
                ? undefined
                : translate(
                    "Choose the organization's prices above to create it there.",
                  )
            }
            onClick={() =>
              openDialog(CreateFromQuoteDialog, {
                resolve: {
                  inputs: values,
                  choices: chosen,
                  templateName: isDraft ? '' : templateName,
                  environments: created,
                  components: request.components,
                  ordersServices: services.length > 0,
                },
              })
            }
          />
        </div>
      </div>
    </>
  );
};

/** What a template contains, opened from its card. */
const TemplateDetailsDialog: FC<{
  resolve: {
    template: InfosystemTemplate;
    onCustomize(template: InfosystemTemplate): void;
  };
}> = ({ resolve: { template, onCustomize } }) => {
  const { closeDialog } = useModal();
  return (
    <ModalDialog
      title={template.name}
      footer={
        <>
          <CloseDialogButton label={translate('Close')} />
          <BaseButton
            variant="tertiary"
            label={translate('Change its functions')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            onClick={() => {
              closeDialog();
              onCustomize(template);
            }}
          />
        </>
      }
    >
      <TemplatePreview template={template} />
    </ModalDialog>
  );
};

/** What the template costs in production, as is, at list prices or the organization's. */
const TemplatePrice: FC<{ template: string }> = ({ template }) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const customer = pricedCustomer(values);
  const request = useMemo<QuoteRequest>(
    () => ({
      template,
      components: null,
      customer,
      project: (customer && values.project?.uuid) || null,
      tier: values.tier,
      choices: {},
      platform: values.platform || null,
    }),
    [template, customer, values.project?.uuid, values.tier, values.platform],
  );
  const { data, error, isPlaceholderData } = useQuery(
    quoteOptions(request, PRODUCTION),
  );
  if (error) {
    return (
      <span className="text-tertiary">{translate('Unable to price it.')}</span>
    );
  }
  if (!data) {
    return <span className="text-tertiary">{translate('Pricing…')}</span>;
  }
  return (
    <span className={cn('flex flex-col', isPlaceholderData && 'opacity-60')}>
      <span className="text-tertiary">
        {translate('Production from')}{' '}
        <span className="font-semibold text-primary">
          {translate('{price} / month', { price: money(Number(data.monthly)) })}
        </span>
      </span>
      {!data.complete && (
        <span className="text-xs text-warning">
          {translate('No offering covers some functions.')}
        </span>
      )}
    </span>
  );
};

/** Production as it runs by default, for the cards' prices. */
const PRODUCTION: PlanEnvironment = {
  key: PRODUCTION_KEY,
  name: '',
  kind: 'production',
  scale: 1,
  oneOfEach: false,
};

/** The picture of a platform on its card. */
const PlatformPicture: FC<{ platform: string }> = ({ platform }) =>
  platform === 'virtual-machines' ? (
    <DesktopTowerIcon weight="bold" className="size-6" />
  ) : (
    <CubeIcon weight="bold" className="size-6" />
  );

/**
 * Where the compute functions of every template run: Kubernetes, virtual
 * machines. Databases, storage and services keep their own categories.
 */
const PlatformSelector: FC<{ platforms: Platform[] }> = ({ platforms }) => {
  const form = useForm<Inputs>();
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  if (!platforms.length) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold text-primary">
        {translate('Runtime platform')}
      </legend>
      <p className="mb-2 text-sm text-tertiary">
        {translate(
          'Where the application functions of every topology run. Databases, storage and services keep their own offerings.',
        )}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {platforms.map((platform) => {
          return (
            <ChoiceCard
              key={platform.category_uuid}
              name="calculator-platform"
              value={platform.category_uuid}
              selected={values.platform === platform.category_uuid}
              onChange={(value) => form.change('platform', value)}
              picture={
                <span className="flex items-center gap-3">
                  <span
                    className="flex size-10 items-center justify-center rounded-md bg-secondary text-brand"
                    aria-hidden
                  >
                    <PlatformPicture platform={platform.key} />
                  </span>
                </span>
              }
              title={platform.name}
              description={platform.description}
              facts={translate('Priced on the offerings of {category}', {
                category: platform.category_title,
              })}
            />
          );
        })}
      </div>
    </fieldset>
  );
};

const TIER_DESCRIPTIONS: Record<TierEnum, () => string> = {
  small: () => translate("Half the template's sizing."),
  medium: () => translate("The template's own sizing."),
  large: () => translate("Twice the template's sizing."),
};

/** The size every function is scaled by, in every environment. */
const SizeSelector: FC = () => {
  const form = useForm<Inputs>();
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold text-primary">
        {translate('Size')}
      </legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {getTierOptions().map((option) => (
          <ChoiceCard
            key={option.value}
            name="calculator-size"
            value={option.value}
            selected={values.tier === option.value}
            onChange={(value) => form.change('tier', value as TierEnum)}
            title={option.label}
            description={TIER_DESCRIPTIONS[option.value]()}
          />
        ))}
      </div>
    </fieldset>
  );
};

/**
 * The calculator, step by step: the starting point, its size, the
 * environments it runs in, and their prices. The draft is kept while
 * templates are looked at, and comes back with "Your own functions".
 */
const CalculatorBody: FC<{
  templates: InfosystemTemplate[];
  categories: SizedCategory[];
  platforms: Platform[];
}> = ({ templates, categories, platforms }) => {
  const form = useForm<Inputs>();
  const { openDialog } = useModal();
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const isDraft = values.template === CUSTOM;
  const defaultCategory =
    categories.find((category) => category.default_vm_category)?.uuid ||
    categories[0]?.uuid ||
    '';
  const [functions, setFunctions] = useState<DraftFunction[]>([]);
  const [environments, setEnvironments] = useState<PlanEnvironment[]>(() =>
    defaultEnvironments(getKindLabel),
  );
  useEffect(() => {
    if (isDraft && !functions.length) {
      setFunctions([newFunction(translate('Function 1'), defaultCategory)]);
    }
  }, [isDraft, functions.length, defaultCategory]);
  const problems = useMemo(
    () =>
      Object.fromEntries(
        functions.map((item) => [
          item.uuid,
          getFunctionProblem(item, functions, {
            name: translate('Name the function.'),
            category: translate('Choose its category.'),
            duplicate: translate('Another function has this name.'),
          }),
        ]),
      ),
    [functions],
  );
  const components = useMemo(
    () =>
      isDraft ? draftRequest(functions, (item) => !problems[item.uuid]) : null,
    [isDraft, functions, problems],
  );
  const [serviceItems, setServiceItems] = useState<ServiceItem[]>([]);
  const customer = pricedCustomer(values);
  const project = (customer && values.project?.uuid) || null;
  const serviceOfferings = useQuery({
    queryKey: ['InfosystemServiceOfferings', customer, project],
    queryFn: ({ signal }) =>
      infosystemTemplatesServiceOfferingsList({
        query: { customer, project },
        signal,
      }).then((response) => response.data),
    placeholderData: keepPreviousData,
  });
  // Only the services that can be ordered at the prices chosen are priced:
  // another organization may not see an offering or a plan picked before.
  const services = useMemo(
    () =>
      servicesRequest(serviceItems).filter((item) =>
        serviceOfferings.data?.some(
          (offering) =>
            offering.uuid === item.offering &&
            offering.plans.some((plan) => plan.uuid === item.plan),
        ),
      ),
    [serviceItems, serviceOfferings.data],
  );
  const debouncedServices = useDebouncedValue(services, 400);
  const serviceQuote = useQuery({
    queryKey: ['InfosystemServiceQuote', customer, project, debouncedServices],
    queryFn: ({ signal }) =>
      infosystemTemplatesServiceQuote({
        body: { customer, project, services: debouncedServices },
        signal,
      }).then((response) => response.data),
    enabled: debouncedServices.length > 0,
    placeholderData: keepPreviousData,
  });
  const customize = (template: InfosystemTemplate) => {
    setFunctions(draftFromTemplate(template.components));
    form.change('template', CUSTOM);
  };
  return (
    <div className="flex flex-col gap-6">
      <PlatformSelector platforms={platforms} />
      <TemplateGallery
        templates={templates}
        value={values.template}
        onChange={(value) => form.change('template', value)}
        renderPrice={(template) => <TemplatePrice template={template.uuid} />}
        onDetails={(template) =>
          openDialog(TemplateDetailsDialog, {
            resolve: { template, onCustomize: customize },
            size: 'xl',
          })
        }
      />
      {isDraft && (
        <section className="flex flex-col gap-2">
          <h5 className="mb-0">{translate('Functions')}</h5>
          <p className="mb-0 text-sm text-tertiary">
            {translate(
              'Each function is priced on the offerings of its category that can provide it. Size is applied on top, and the environments below run it at their own share.',
            )}
          </p>
          <FunctionsEditor
            functions={functions}
            categories={categories}
            problems={problems}
            onChange={setFunctions}
          />
        </section>
      )}
      <SizeSelector />
      <EnvironmentsEditor
        environments={environments}
        onChange={setEnvironments}
      />
      <ServicesEditor
        offerings={serviceOfferings.data || []}
        items={serviceItems}
        quote={services.length ? serviceQuote.data : undefined}
        onChange={setServiceItems}
      />
      <QuotePanel
        templates={templates}
        categories={categories}
        components={components}
        environments={environments}
        services={services}
        serviceQuote={services.length ? serviceQuote.data : undefined}
      />
    </div>
  );
};

/**
 * Plans what a typical infosystem costs, environment by environment: each
 * function on the offerings that can provide it, one chosen per function,
 * priced in every environment it runs in. An infosystem starts from the
 * result.
 */
export const TemplateCalculator: FC = () => {
  const { params: search } = useRoute();
  const params = {
    template: search.get('template') ?? undefined,
    customer: search.get('customer') ?? undefined,
  };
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
  const categories = useSizedCategories();
  const platforms = useQuery({
    queryKey: ['InfosystemPlatforms'],
    queryFn: () =>
      infosystemTemplatesPlatformsList().then((response) => response.data),
    staleTime: 5 * 60 * 1000,
  });
  const initialValues = useMemo<Inputs>(
    () => ({
      // Most applications run on the first platform, Kubernetes.
      platform: platforms.data?.[0]?.category_uuid || null,
      template: params.template || templates.data?.[0]?.uuid || CUSTOM,
      // Opened for an organization, its prices; list prices otherwise.
      pricing: customer.data ? 'organization' : 'list',
      customer: customer.data
        ? { uuid: customer.data.uuid, name: customer.data.name }
        : null,
      tier: 'medium',
    }),
    [params.template, templates.data, customer.data, platforms.data],
  );
  if (
    templates.isLoading ||
    categories.isLoading ||
    platforms.isLoading ||
    (params.customer && customer.isLoading)
  ) {
    return <LoadingSpinner />;
  }
  if (templates.error) {
    return <LoadingErred loadData={templates.refetch} />;
  }
  if (categories.error) {
    return <LoadingErred loadData={categories.refetch} />;
  }
  return (
    <div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalculatorIcon weight="bold" />
            {translate('Price calculator')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Form<Inputs>
            onSubmit={() => undefined}
            initialValues={initialValues}
            render={() => (
              <CalculatorBody
                templates={templates.data || []}
                categories={categories.data || []}
                platforms={platforms.data || []}
              />
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
};
