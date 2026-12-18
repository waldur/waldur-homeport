import {
  CheckCircleIcon,
  CubeIcon,
  DesktopTowerIcon,
  FilePdfIcon,
  InfoIcon,
  PencilSimpleIcon,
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
import { PageHeader, SectionCard } from 'waldur-layout';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import {
  CellHint,
  Column,
  renderFieldOrDash,
  Table,
  useRowsTable,
} from 'waldur-table';
import {
  AlertItem,
  Badge,
  BaseButton,
  Checkbox,
  CloseDialogButton,
  cn,
  DialogSection,
  FormText,
  HelpIcon,
  LoadingSpinner,
  ModalDialog,
  ModeOptionGroup,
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
import { EnvironmentsEditor } from './EnvironmentsEditor';
import { FunctionsEditor } from './FunctionsEditor';
import { ServiceItem, ServicesEditor, servicesRequest } from './ServicesEditor';
import { TemplateGallery } from './TemplateGallery';
import { useButtonSize } from './useButtonSize';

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

/** The headed parts of a card, a line between one and the next. */
const CARD_PARTS =
  'flex flex-col gap-6 *:min-w-0 [&>section+section]:border-t [&>section+section]:border-secondary [&>section+section]:pt-6';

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
}> = ({ row, onChoose }) => (
  <NativeSelect
    size="sm"
    className="min-w-44"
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
  <div className="flex items-center gap-2">
    <Checkbox
      checked={included}
      onCheckedChange={onToggle}
      aria-label={translate('Include {name} in {phase}', {
        name,
        phase: environment,
      })}
    />
    {cell.monthly === null ? (
      <CellHint hint={cell.problem}>
        <Badge variant="danger" shape="pill">
          {NOT_AVAILABLE()}
        </Badge>
      </CellHint>
    ) : (
      <CellHint hint={sizing}>
        <span className={included ? undefined : 'text-quaternary line-through'}>
          {money(cell.monthly)}
        </span>
      </CellHint>
    )}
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
  /** Whether newer prices are on their way. */
  updating: boolean;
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
  updating,
}) => {
  const buttonSize = useButtonSize();
  // The table draws its buttons in the section's heading row.
  const [toolbarNode, setToolbarNode] = useState<HTMLDivElement | null>(null);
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
        width: '150px',
        render: ({ row }) => (
          <CellHint
            hint={[getRoleLabel(row.role), row.category_title]
              .filter(Boolean)
              .join(' · ')}
          >
            {row.name}
          </CellHint>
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
            <div className="flex items-center gap-1">
              {reason ? (
                <CellHint hint={reason}>
                  <Badge variant="danger" shape="pill">
                    {translate('Not allowed')}
                  </Badge>
                </CellHint>
              ) : (
                <OfferingSelect
                  row={row}
                  onChoose={(offering) =>
                    handlers.current.onChoose(row.uuid, offering)
                  }
                />
              )}
              {chosenCandidate?.usage_components?.length ? (
                <HelpIcon
                  label={translate('Plus usage: {components}', {
                    components: chosenCandidate.usage_components.join(', '),
                  })}
                />
              ) : null}
            </div>
          );
        },
      },
      ...environments.map((environment): Column<QuoteComponent> => ({
        title: environment.name || getKindLabel(environment.kind),
        width: '120px',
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
    <DialogSection
      headingLevel={4}
      title={
        <>
          <span className="text-base">
            {translate('Resources from the marketplace')}
          </span>
          <HelpIcon label={translate('Prices per month')} />
        </>
      }
      actions={<div ref={setToolbarNode} />}
      aria-busy={updating}
      className={cn(updating && 'opacity-60')}
    >
      <Table<QuoteComponent>
        {...tableProps}
        columns={columns}
        rowKey="uuid"
        title={translate('Resources from the marketplace')}
        hasActionBar={false}
        fullWidth
        // In a card, not on the page: on a phone it stays within the section.
        className="max-sm:mx-0 max-sm:rounded-lg"
        portal={{ toolbar: toolbarNode }}
        verboseName={translate('functions')}
        hasQuery={false}
        hasPagination={false}
        minHeight="auto"
        placeholderHasRetry={false}
        rowVariant={({ row }) => (getBlockedReason(row) ? 'danger' : undefined)}
        enableExport
        dropdownActionsSize={buttonSize}
        tableActions={actions}
      />
    </DialogSection>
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
            iconNode={<CheckCircleIcon weight="bold" />}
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
            <div className="flex flex-col gap-4">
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
            </div>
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
  /** The steps before the prices. */
  children: ReactNode;
  templates: InfosystemTemplate[];
  categories: SizedCategory[];
  /** The draft's functions that can be priced; null for a template. */
  components: DraftComponentRequest[] | null;
  environments: PlanEnvironment[];
  /** The services priced beside it, and their prices. */
  services: ServiceItemRequest[];
  serviceQuote?: ServiceQuote;
}> = ({
  children,
  templates,
  categories,
  components,
  environments,
  services,
  serviceQuote,
}) => {
  const buttonSize = useButtonSize();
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

  // One form, read top to bottom: what runs, where, and what it costs.
  const renderForm = (cost: ReactNode, resources?: ReactNode) => (
    <div className="flex flex-col gap-4">
      {children}
      <SectionCard
        title={translate('What it costs')}
        contentClassName={CARD_PARTS}
      >
        <DialogSection
          headingLevel={4}
          title={<span className="text-base">{translate('Prices')}</span>}
        >
          <PricingFields />
        </DialogSection>
        <DialogSection
          headingLevel={4}
          title={<span className="text-base">{translate('Monthly cost')}</span>}
        >
          {cost}
        </DialogSection>
        {resources}
      </SectionCard>
    </div>
  );
  if (!request) {
    return renderForm(
      <FormText>
        {isDraft
          ? translate(
              'Name a function and choose its category to see the price.',
            )
          : translate('Choose a template to see the price.')}
      </FormText>,
    );
  }
  if (results.error) {
    return renderForm(<LoadingErred loadData={results.refetch} />);
  }
  if (!production || debouncedEnvironments.some((e) => !quotes[e.key])) {
    return renderForm(<LoadingSpinner />);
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
  return renderForm(
    <div
      aria-busy={updating}
      className={cn('flex flex-col gap-4', updating && 'opacity-60')}
    >
      <StatCardGrid
        size="sm"
        spaceless
        stats={[
          ...debouncedEnvironments.map((environment) => ({
            label: environment.name || getKindLabel(environment.kind),
            value: money(monthly[environment.key]),
            footer: isReference(environment)
              ? translate('{price} per year', {
                  price: money(productionMonthly * 12),
                })
              : undefined,
          })),
          ...(services.length
            ? [
                {
                  label: translate('Services'),
                  value: money(servicesMonthly),
                  footer: translate('plus {price} once', {
                    price: money(servicesOnce),
                  }),
                },
              ]
            : []),
        ]}
      />
      {services.length > 0 && (
        <p className="mb-0 text-sm font-medium">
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
      {!production.complete && (
        <AlertItem
          type="floating"
          variant="warning"
          title={translate(
            'No offering covers some functions: the totals leave them out.',
          )}
        />
      )}
      <p className="mb-0 text-sm text-quaternary" role="status">
        {updating
          ? translate('Updating prices…')
          : request.customer
            ? translate(
                "The plans' prices as of {date}, net (excluding VAT) and before the organization's discounts and credit.",
                { date: formatDate(new Date()) },
              )
            : translate('List prices as of {date}, net (excluding VAT).', {
                date: formatDate(new Date()),
              })}
      </p>
    </div>,
    <>
      <ResourcesTable
        updating={updating}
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
          <BaseButton
            variant="tertiary"
            size={buttonSize}
            label={translate('Cost plan PDF')}
            iconNode={<FilePdfIcon weight="bold" />}
            onClick={exportPdf}
            pending={exporting}
          />
        }
      />
      <div className="flex justify-end">
        <BaseButton
          variant="primary"
          size="lg"
          label={translate('Create infosystem')}
          iconNode={<CheckCircleIcon weight="bold" />}
          disabled={!customer}
          disabledReason={
            customer
              ? undefined
              : translate(
                  "Choose the organization's prices to create it there.",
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
    </>,
  );
};

/** What a template contains, opened from beside the section's title. */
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

/**
 * What each template costs in production, as is, in words: at list prices
 * or the organization's.
 */
const useTemplatePrices = (templates: InfosystemTemplate[]) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const customer = pricedCustomer(values);
  const results = useQueries({
    queries: templates.map((template) =>
      quoteOptions(
        {
          template: template.uuid,
          components: null,
          customer,
          project: (customer && values.project?.uuid) || null,
          tier: values.tier,
          choices: {},
          platform: values.platform || null,
        },
        PRODUCTION,
      ),
    ),
  });
  return Object.fromEntries(
    templates.map((template, index) => {
      const { data, error } = results[index];
      if (error) return [template.uuid, translate('Unable to price it.')];
      if (!data) return [template.uuid, translate('Pricing…')];
      const price = translate('Production from {price} / month.', {
        price: money(Number(data.monthly)),
      });
      return [
        template.uuid,
        data.complete
          ? price
          : `${price} ${translate('No offering covers some functions.')}`,
      ];
    }),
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
    <DesktopTowerIcon weight="bold" />
  ) : (
    <CubeIcon weight="bold" />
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
    <DialogSection
      headingLevel={4}
      title={
        <>
          <span className="text-base">{translate('Runtime platform')}</span>
          <HelpIcon
            label={translate(
              'Applies to application functions. Databases, storage and services keep their own offerings.',
            )}
          />
        </>
      }
    >
      <ModeOptionGroup
        size="md"
        ariaLabel={translate('Runtime platform')}
        value={values.platform}
        onSelect={(value) => form.change('platform', value)}
        options={platforms.map((platform) => ({
          key: platform.category_uuid,
          title: platform.name,
          description: platform.description,
          icon: <PlatformPicture platform={platform.key} />,
        }))}
      />
    </DialogSection>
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
    <DialogSection
      headingLevel={4}
      title={<span className="text-base">{translate('Size')}</span>}
    >
      <ModeOptionGroup
        size="md"
        ariaLabel={translate('Size')}
        className="sm:grid-cols-3"
        value={values.tier}
        onSelect={(value) => form.change('tier', value as TierEnum)}
        options={getTierOptions().map((option) => ({
          key: option.value,
          title: option.label,
          description: TIER_DESCRIPTIONS[option.value](),
        }))}
      />
    </DialogSection>
  );
};

/**
 * The calculator, step by step: the starting point, its size, the
 * environments it runs in, and their prices. The draft is kept while
 * templates are looked at, and comes back with "Add your own functions".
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
  const buttonSize = useButtonSize();
  const [addingOwn, setAddingOwn] = useState(false);
  const prices = useTemplatePrices(templates);
  const selected = templates.find((item) => item.uuid === values.template);
  return (
    <QuotePanel
      templates={templates}
      categories={categories}
      components={components}
      environments={environments}
      services={services}
      serviceQuote={services.length ? serviceQuote.data : undefined}
    >
      <SectionCard
        title={translate('What you run')}
        contentClassName={CARD_PARTS}
      >
        <PlatformSelector platforms={platforms} />
        {templates.length > 0 && (
          <DialogSection
            headingLevel={4}
            title={
              <span className="text-base">{translate('Starting point')}</span>
            }
            actions={
              selected && (
                <BaseButton
                  variant="tertiary"
                  size={buttonSize}
                  label={translate('Details of {name}', {
                    name: selected.name,
                  })}
                  iconNode={<InfoIcon weight="bold" />}
                  onClick={() =>
                    openDialog(TemplateDetailsDialog, {
                      resolve: { template: selected, onCustomize: customize },
                      size: 'xl',
                    })
                  }
                />
              )
            }
          >
            <TemplateGallery
              templates={templates}
              value={values.template}
              onChange={(value) => {
                setAddingOwn(value === CUSTOM);
                form.change('template', value);
              }}
              prices={prices}
            />
          </DialogSection>
        )}
        {isDraft && (
          <FunctionsEditor
            functions={functions}
            categories={categories}
            problems={problems}
            onChange={setFunctions}
            autoFocus={addingOwn}
          />
        )}
        <SizeSelector />
      </SectionCard>
      <SectionCard
        title={translate('Where it runs')}
        contentClassName={CARD_PARTS}
      >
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
      </SectionCard>
    </QuotePanel>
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
    <>
      <PageHeader
        title={translate('Price calculator')}
        description={translate(
          'Choose what the infosystem runs and where, and see what each environment costs.',
        )}
      />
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
    </>
  );
};
