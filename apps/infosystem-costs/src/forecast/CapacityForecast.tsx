import {
  BuildingsIcon,
  CalculatorIcon,
  PlusIcon,
  SquaresFourIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import {
  FC,
  MutableRefObject,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import { ChartSpecView } from 'waldur-charts';
import { AsyncSelectGroup, SelectGroup } from 'waldur-form';
import { formatDate, translate } from 'waldur-i18n-runtime';
import { formatSizing, LoadingErred } from 'waldur-infosystem';
import {
  CapacityQuote,
  CapacityQuoteOffering,
  CategoryComponent,
  ChartSpec,
  Infosystem,
  infosystemsCapacityRetrieve,
  infosystemsRetrieve,
  infosystemTemplatesCapacityQuote,
} from 'waldur-js-client';
import { QueryState, SectionCard } from 'waldur-layout';
import { useNotify } from 'waldur-notifications';
import { useShellTheme } from 'waldur-shell';
import {
  CellHint,
  Column,
  Table as RowsTable,
  SimpleTable,
  useRowsTable,
} from 'waldur-table';
import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  Input,
  LoadingSpinner,
  NoResult,
  NumberInput,
  Radio,
  StatCardGrid,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
  useDebouncedValue,
} from 'waldur-ui';

import {
  infosystemAutocomplete,
  organizationAutocomplete,
} from '../calculator/autocompletes';
import { useButtonSize } from '../calculator/useButtonSize';
import { SizedCategory, useSizedCategories } from '../categories';
import { useRoute } from '../router';
import { defaultCurrency } from '../runtime';

import {
  environmentsFromCapacity,
  forecastCosts,
  ForecastCosts,
  ForecastEnvironment,
  forecastSizings,
  growthOf,
  hasCapacity,
  MAX_YEARS,
  newEnvironment,
  offeringProblem,
  sizingInYear,
  yearsOf,
} from './model';

interface NamedRef {
  uuid: string;
  name?: string;
}

type InfosystemRef = Pick<Infosystem, 'uuid' | 'name' | 'customer'>;

interface Inputs {
  customer?: NamedRef | null;
  infosystem?: InfosystemRef | null;
  category?: string;
  horizon: string;
}

type ForecastCategory = SizedCategory;

/** The environments edited so far, by the inputs they were edited for. */
type Drafts = MutableRefObject<Record<string, ForecastEnvironment[]>>;

// An exact quote simulates the organization's month for every sizing: the
// backend takes this many at most.
const MAX_EXACT_ENVIRONMENTS = 10;

const money = (value?: number | null) =>
  value === null || value === undefined ? '—' : defaultCurrency(value);

const getYearLabel = (year: number) => translate('Year {year}', { year });

/**
 * The environments being forecast, edited in place: a name, the first
 * year's amount of each of the category's components, and how much more
 * the environment needs each year, for all of them or, once asked for, for
 * each component.
 */
const EnvironmentsEditor: FC<{
  environments: ForecastEnvironment[];
  components: CategoryComponent[];
  onChange(environments: ForecastEnvironment[]): void;
}> = ({ environments, components, onChange }) => {
  const buttonSize = useButtonSize();
  const [perComponent, setPerComponent] = useState(() =>
    environments.some((environment) => Object.keys(environment.growth).length),
  );
  const update = (id: string, change: Partial<ForecastEnvironment>) =>
    onChange(
      environments.map((environment) =>
        environment.id === id ? { ...environment, ...change } : environment,
      ),
    );
  const amount = (value: number | string) => Math.max(Number(value) || 0, 0);
  const togglePerComponent = (checked: boolean) => {
    setPerComponent(checked);
    if (!checked) {
      // Every component grows at the environment's rate again.
      onChange(
        environments.map((environment) => ({ ...environment, growth: {} })),
      );
    }
  };
  return (
    <SectionCard
      title={translate('Environments')}
      actions={
        <Switch
          size="sm"
          checked={perComponent}
          onCheckedChange={togglePerComponent}
          label={translate('Growth per component')}
          tooltip={translate(
            "Let a component grow at a rate of its own instead of the environment's.",
          )}
        />
      }
      contentClassName="flex flex-col gap-3"
    >
      {/* The card sets a table right under its divider, for a header band;
          this one has none, so it keeps the card's usual 16px. */}
      <Table density="compact" containerClassName="pt-4">
        <TableHeader>
          <TableRow divided={false}>
            <TableHead className="ps-0">{translate('Environment')}</TableHead>
            {components.map((component) => (
              <TableHead key={component.type}>
                {translate('{component} in year 1', {
                  component: component.name,
                })}
              </TableHead>
            ))}
            <TableHead>{translate('Growth a year')}</TableHead>
            <TableHead className="w-11.5">
              <span className="sr-only">{translate('Actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {environments.map((environment) => (
            <TableRow
              key={environment.id}
              hoverable={false}
              divided={false}
              data-testid="forecast-environment"
            >
              <TableCell className="align-top ps-0">
                <Input
                  aria-label={translate('Environment name')}
                  value={environment.name}
                  onChange={(event) =>
                    update(environment.id, { name: event.target.value })
                  }
                />
              </TableCell>
              {components.map((component) => (
                <TableCell key={component.type} className="align-top">
                  <div className="flex flex-col gap-1 min-w-32">
                    <NumberInput
                      aria-label={translate('{component} in {environment}', {
                        component: component.name,
                        environment: environment.name,
                      })}
                      min={0}
                      value={environment.amounts[component.type] ?? 0}
                      unit={component.measured_unit}
                      onValueChange={(value) =>
                        update(environment.id, {
                          amounts: {
                            ...environment.amounts,
                            [component.type]: amount(value),
                          },
                        })
                      }
                    />
                    {perComponent && (
                      <NumberInput
                        size="sm"
                        aria-label={translate(
                          'Yearly growth of {component} in {environment}',
                          {
                            component: component.name,
                            environment: environment.name,
                          },
                        )}
                        min={0}
                        value={growthOf(environment, component.type)}
                        unit={translate('% a year')}
                        onValueChange={(value) =>
                          update(environment.id, {
                            growth: {
                              ...environment.growth,
                              [component.type]: amount(value),
                            },
                          })
                        }
                      />
                    )}
                  </div>
                </TableCell>
              ))}
              <TableCell className="align-top">
                <div className="min-w-28">
                  <NumberInput
                    aria-label={translate('Yearly growth of {environment}', {
                      environment: environment.name,
                    })}
                    min={0}
                    value={environment.rate}
                    unit="%"
                    onValueChange={(value) =>
                      update(environment.id, { rate: amount(value) })
                    }
                  />
                </div>
              </TableCell>
              <TableCell className="align-top">
                <BaseButton
                  variant="text-danger"
                  size={buttonSize}
                  iconNode={<TrashIcon weight="bold" />}
                  aria-label={translate('Remove {environment}', {
                    environment: environment.name,
                  })}
                  tooltip={
                    environments.length === 1
                      ? translate('A forecast needs at least one environment.')
                      : undefined
                  }
                  disabled={environments.length === 1}
                  onClick={() =>
                    onChange(
                      environments.filter((item) => item.id !== environment.id),
                    )
                  }
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div>
        <BaseButton
          variant="text-primary"
          size={buttonSize}
          className="px-0"
          label={translate('Add environment')}
          iconNode={<PlusIcon weight="bold" />}
          onClick={() =>
            onChange([
              ...environments,
              newEnvironment(
                translate('Environment {number}', {
                  number: environments.length + 1,
                }),
              ),
            ])
          }
        />
      </div>
    </SectionCard>
  );
};

interface ForecastRow {
  id: string;
  name: string;
  /** The capacity it needs each year, in words; empty for the total rows. */
  sizings: string[];
  values: (number | null)[];
  /** Why a year is not priced, where it is not. */
  problems: string[];
  total: number | null;
  kind: 'environment' | 'total' | 'cumulative';
}

const forecastRows = (
  costs: ForecastCosts,
  environments: ForecastEnvironment[],
  components: CategoryComponent[],
  horizon: number,
): ForecastRow[] => {
  const types = components.map((component) => component.type);
  const refs = components.map((component) => ({
    ...component,
    measured_unit: component.measured_unit || '',
  }));
  return [
    ...environments.map((environment): ForecastRow => ({
      id: environment.id,
      name: environment.name,
      sizings: yearsOf(horizon).map((year) =>
        formatSizing(
          Object.fromEntries(
            Object.entries(sizingInYear(environment, types, year)).filter(
              ([, amount]) => amount > 0,
            ),
          ),
          refs,
        ),
      ),
      values: costs.byEnvironment[environment.id],
      problems: costs.problems[environment.id],
      total: costs.byEnvironment[environment.id].some((v) => v === null)
        ? null
        : costs.byEnvironment[environment.id].reduce(
            (sum, value) => sum + (value || 0),
            0,
          ),
      kind: 'environment',
    })),
    {
      id: 'total',
      name: translate('Total per year'),
      sizings: [],
      values: costs.yearly,
      problems: [],
      total: costs.total,
      kind: 'total',
    },
    {
      id: 'cumulative',
      name: translate('Cumulative'),
      sizings: [],
      values: costs.cumulative,
      problems: [],
      total: null,
      kind: 'cumulative',
    },
  ];
};

const ForecastTable: FC<{
  title: string;
  rows: ForecastRow[];
  horizon: number;
  actions: ReactNode;
}> = ({ title, rows, horizon, actions }) => {
  const exportRef = useRef(rows);
  exportRef.current = rows;
  const tableProps = useRowsTable<ForecastRow>(
    'InfosystemCapacityForecast',
    rows,
    rows,
    {
      exportTitle: translate('Capacity forecast'),
      exportFields: () => [
        translate('Environment'),
        ...yearsOf(horizon).map(getYearLabel),
        translate('Total'),
      ],
      exportData: () =>
        exportRef.current.map((row) => [
          row.name,
          ...row.values.map((value) =>
            value === null ? '' : value.toFixed(2),
          ),
          row.total === null ? '' : row.total.toFixed(2),
        ]),
    },
  );
  const columns = useMemo<Column<ForecastRow>[]>(
    () => [
      {
        title: translate('Environment'),
        render: ({ row }) => <>{row.name}</>,
      },
      ...yearsOf(horizon).map((year, index): Column<ForecastRow> => ({
        title: getYearLabel(year),
        render: ({ row }) =>
          row.values[index] === null ? (
            <CellHint hint={row.problems[index]}>
              <Badge variant="danger" shape="pill">
                {translate('Not covered')}
              </Badge>
            </CellHint>
          ) : (
            <CellHint hint={row.sizings[index]}>
              {money(row.values[index])}
            </CellHint>
          ),
      })),
      {
        title: translate('Total'),
        render: ({ row }) => <>{money(row.total)}</>,
      },
    ],
    [horizon],
  );
  return (
    <RowsTable<ForecastRow>
      {...tableProps}
      columns={columns}
      rowKey="id"
      title={title}
      verboseName={translate('environments')}
      hasQuery={false}
      hasPagination={false}
      placeholderHasRetry={false}
      hideRefresh
      minHeight="auto"
      tableActions={actions}
      enableExport
    />
  );
};

const costChart = (
  costs: ForecastCosts,
  environments: ForecastEnvironment[],
  horizon: number,
): ChartSpec => {
  const categories = yearsOf(horizon).map(getYearLabel);
  return {
    chart_type: 'stacked_bar',
    title: translate('Cost per year'),
    x: { type: 'category', categories },
    y: { type: 'value', min: 0 },
    series: environments.map((environment) => ({
      name: environment.name,
      points: categories.map((year, index) => [
        year,
        costs.byEnvironment[environment.id][index],
      ]),
      labels: costs.byEnvironment[environment.id].map((value) => money(value)),
    })),
  };
};

interface OfferingCosts {
  offering: CapacityQuoteOffering;
  costs: ForecastCosts;
}

/**
 * Every offering the organization may order, side by side: what the first
 * year costs a month and the whole forecast, or why it cannot price it.
 * The one chosen is what the rest of the page shows.
 */
const OfferingsComparison: FC<{
  offerings: OfferingCosts[];
  chosen: string;
  horizon: number;
  onChoose(offering: string): void;
}> = ({ offerings, chosen, horizon, onChoose }) => {
  const columns = useMemo<Column<OfferingCosts>[]>(
    () => [
      {
        title: translate('Offering'),
        render: ({ row }) => (
          <Radio
            name="forecast-offering"
            checked={row.offering.offering_uuid === chosen}
            onChange={() => onChoose(row.offering.offering_uuid)}
            label={row.offering.offering_name}
          />
        ),
      },
      {
        title: translate('Provider'),
        render: ({ row }) => <>{row.offering.provider_name}</>,
      },
      {
        title: translate('Year 1 per month'),
        render: ({ row }) => <>{money(row.costs.yearly[0] / 12)}</>,
      },
      {
        title: translate('Total over {count} years', { count: horizon }),
        render: ({ row }) =>
          row.offering.complete ? (
            <>{money(row.costs.total)}</>
          ) : (
            <CellHint
              hint={
                offeringProblem(row.offering) ||
                translate('No plan covers the sizing.')
              }
            >
              <Badge variant="danger" shape="pill">
                {translate('Not covered')}
              </Badge>
            </CellHint>
          ),
      },
    ],
    [chosen, horizon, onChoose],
  );
  return <SimpleTable<OfferingCosts> columns={columns} rows={offerings} />;
};

/**
 * The first year on the chosen offering at the organization's own prices:
 * its month simulated with its discounts and credit, asked for when wanted,
 * as it takes a second or so for each environment.
 */
const ExactFirstYear: FC<{
  request: { customer: string; category: string };
  offering: string;
  environments: ForecastEnvironment[];
  components: CategoryComponent[];
}> = ({ request, offering, environments, components }) => {
  const { showSuccess, showError } = useNotify();
  const sizings = useMemo(
    () =>
      forecastSizings(
        environments.filter((environment) =>
          Object.values(environment.amounts).some((amount) => amount > 0),
        ),
        components.map((component) => component.type),
        1,
      ),
    [environments, components],
  );
  const exact = useMutation({
    mutationFn: () =>
      infosystemTemplatesCapacityQuote({
        body: { ...request, offering, exact: true, sizings },
      }).then((response) => ({
        monthly: (response.data.offerings[0]?.rows || []).reduce(
          (sum, row) => (row.fits ? sum + Number(row.monthly || 0) : sum),
          0,
        ),
        complete: Boolean(response.data.offerings[0]?.complete),
      })),
  });
  const tooMany = sizings.length > MAX_EXACT_ENVIRONMENTS;
  return (
    <BaseButton
      variant="tertiary"
      size="lg"
      label={translate('Check prices')}
      iconNode={<CalculatorIcon weight="bold" />}
      pending={exact.isPending}
      disabled={tooMany || !sizings.length}
      tooltip={
        tooMany
          ? translate('At most {count} environments can be checked at once.', {
              count: MAX_EXACT_ENVIRONMENTS,
            })
          : translate(
              "Year 1 at the organization's prices, with its discounts and credit.",
            )
      }
      onClick={() =>
        exact.mutate(undefined, {
          onSuccess: (result) =>
            result.complete
              ? showSuccess(
                  translate(
                    "Year 1 at the organization's prices, with its discounts and credit: {price} / month.",
                    { price: money(result.monthly) },
                  ),
                )
              : showError(
                  translate(
                    'The organization cannot order a plan of this offering for every environment.',
                  ),
                ),
          onError: () =>
            showError(
              translate("Unable to price at the organization's prices."),
            ),
        })
      }
    />
  );
};

const ForecastResults: FC<{
  quote: CapacityQuote;
  request: { customer: string; category: string };
  environments: ForecastEnvironment[];
  components: CategoryComponent[];
  horizon: number;
}> = ({ quote, request, environments, components, horizon }) => {
  const { theme } = useShellTheme();
  const [chosen, setChosen] = useState<string>();
  const offerings = useMemo(
    () =>
      quote.offerings
        .map((offering) => ({
          offering,
          costs: forecastCosts(offering, environments, horizon),
        }))
        // What covers everything first, cheapest first, as the backend
        // sorts them for the first year.
        .sort(
          (a, b) =>
            Number(b.offering.complete) - Number(a.offering.complete) ||
            a.costs.total - b.costs.total,
        ),
    [quote, environments, horizon],
  );
  const current =
    offerings.find((item) => item.offering.offering_uuid === chosen) ||
    offerings[0];
  const costs = current?.costs;
  const rows = useMemo(
    () => (costs ? forecastRows(costs, environments, components, horizon) : []),
    [costs, environments, components, horizon],
  );
  const chart = useMemo(
    () => (costs ? costChart(costs, environments, horizon) : null),
    [costs, environments, horizon],
  );
  if (!current) {
    return (
      <p className="text-tertiary">
        {translate(
          'The organization cannot order any offering of this category.',
        )}
      </p>
    );
  }
  const offeringName = current.offering.offering_name;
  const priceNote = translate(
    "The plans' prices as of {date}, net (excluding VAT) and before the organization's discounts and credit, for every year.",
    { date: formatDate(new Date()) },
  );
  return (
    <div className="flex flex-col gap-5">
      <SectionCard
        title={translate('Offerings')}
        description={priceNote}
        contentClassName="flex flex-col gap-6"
      >
        <OfferingsComparison
          offerings={offerings}
          chosen={current.offering.offering_uuid}
          horizon={horizon}
          onChoose={setChosen}
        />
        {/* What the offering chosen above comes to. */}
        <section className="flex flex-col gap-3 border-t border-secondary pt-6">
          <StatCardGrid
            size="sm"
            spaceless
            stats={[
              {
                label: getYearLabel(1),
                value: money(costs.yearly[0]),
                footer: translate('{price} / month', {
                  price: money(costs.yearly[0] / 12),
                }),
              },
              {
                label: getYearLabel(horizon),
                value: money(costs.yearly[horizon - 1]),
                footer: translate('{price} / month', {
                  price: money(costs.yearly[horizon - 1] / 12),
                }),
              },
              {
                label: translate('Total over {count} years', {
                  count: horizon,
                }),
                value: money(costs.total),
              },
            ]}
          />
          {!costs.complete && (
            <AlertItem
              variant="warning"
              type="floating"
              title={translate(
                'No plan of this offering covers some environments: the totals leave them out.',
              )}
            />
          )}
          {chart && (
            <ChartSpecView spec={chart} theme={theme} height={280} hideTitle />
          )}
        </section>
      </SectionCard>
      <ForecastTable
        title={translate('Cost per year on {offering}', {
          offering: offeringName,
        })}
        rows={rows}
        horizon={horizon}
        actions={
          <ExactFirstYear
            request={request}
            offering={current.offering.offering_uuid}
            environments={environments}
            components={components}
          />
        }
      />
    </div>
  );
};

const InputFields: FC<{ categories: ForecastCategory[] }> = ({
  categories,
}) => {
  const form = useForm<Inputs>();
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const customer = values.customer?.uuid;
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
  const loadInfosystems = useMemo(
    () => infosystemAutocomplete(customer),
    [customer],
  );
  // An infosystem of another organization is not where this one starts.
  useEffect(() => {
    if (values.infosystem && values.infosystem.customer !== customer) {
      form.change('infosystem', null);
    }
  }, [customer, values.infosystem, form]);
  return (
    <div className="grid grid-cols-1 md:grid-cols-6 gap-x-5">
      <div className="md:col-span-2">
        <AsyncSelectGroup
          name="customer"
          label={translate('Organization')}
          tooltip={translate('Priced at the plans it may order.')}
          tooltipEnd
          loadOptions={loadOrganizations}
          defaultOptions
          getOptionValue={(option) => option.uuid}
          getOptionLabel={(option) => option.name || option.uuid}
          isClearable={false}
          spaceless
        />
      </div>
      <div className="md:col-span-2">
        <AsyncSelectGroup
          name="infosystem"
          label={translate('Start from an infosystem')}
          tooltip={translate(
            'Optional: its environments start from what they run on today.',
          )}
          tooltipEnd
          placeholder={translate('Start empty')}
          loadOptions={loadInfosystems}
          cacheUniqs={[customer]}
          defaultOptions={Boolean(customer)}
          getOptionValue={(option) => option.uuid}
          getOptionLabel={(option) => option.name || option.uuid}
          noOptionsMessage={() => translate('No infosystems found')}
          isClearable
          isDisabled={!customer}
          spaceless
        />
      </div>
      <SelectGroup
        name="category"
        label={translate('Category')}
        options={categories.map((category) => ({
          value: category.uuid,
          label: category.title,
        }))}
        simpleValue
        isClearable={false}
        spaceless
      />
      <SelectGroup
        name="horizon"
        label={translate('Years')}
        options={yearsOf(MAX_YEARS).map((year) => ({
          value: String(year),
          label: String(year),
        }))}
        simpleValue
        isClearable={false}
        spaceless
      />
    </div>
  );
};

/**
 * The environments and what they cost: priced again as they change, which
 * takes a moment, so the last prices stay, dimmed, until the new ones come.
 */
const ForecastQuote: FC<{
  values: Inputs;
  category: ForecastCategory;
  initialEnvironments: ForecastEnvironment[];
  onEdit(environments: ForecastEnvironment[]): void;
}> = ({ values, category, initialEnvironments, onEdit }) => {
  const components = useMemo(() => category.components || [], [category]);
  const [environments, setEnvironments] =
    useState<ForecastEnvironment[]>(initialEnvironments);
  const change = (next: ForecastEnvironment[]) => {
    setEnvironments(next);
    onEdit(next);
  };
  const horizon = Number(values.horizon) || 1;
  const customer = values.customer?.uuid;
  const request = useMemo(
    () =>
      customer && hasCapacity(environments)
        ? {
            customer,
            category: category.uuid,
            sizings: forecastSizings(
              environments,
              components.map((component) => component.type),
              horizon,
            ),
          }
        : null,
    [customer, category, components, environments, horizon],
  );
  const debounced = useDebouncedValue(request, 300);
  const quote = useQuery({
    queryKey: ['CapacityForecastQuote', debounced],
    // React Query aborts the request for inputs that have changed since.
    queryFn: ({ signal }) =>
      infosystemTemplatesCapacityQuote({ body: debounced, signal }).then(
        (response) => response.data,
      ),
    enabled: Boolean(debounced),
    placeholderData: keepPreviousData,
  });
  const updating = debounced !== request || quote.isPlaceholderData;
  return (
    <div className="flex flex-col gap-5">
      <EnvironmentsEditor
        environments={environments}
        components={components}
        onChange={change}
      />
      {!hasCapacity(environments) ? (
        <p className="text-tertiary">
          {translate('Enter the capacity an environment needs to price it.')}
        </p>
      ) : quote.isError ? (
        <LoadingErred loadData={quote.refetch} />
      ) : !quote.data ? (
        <LoadingSpinner />
      ) : (
        <div aria-busy={updating} className={cn(updating && 'opacity-60')}>
          <ForecastResults
            quote={quote.data}
            request={{ customer, category: category.uuid }}
            environments={environments}
            components={components}
            horizon={horizon}
          />
        </div>
      )}
    </div>
  );
};

/**
 * Where the forecast starts: the infosystem's environments as they run
 * today in the chosen category's components, or one empty environment.
 * What has been edited for other inputs is kept, and comes back when they
 * are chosen again.
 */
const ForecastStart: FC<{
  values: Inputs;
  categories: ForecastCategory[];
  drafts: Drafts;
}> = ({ values, categories, drafts }) => {
  const category = categories.find((item) => item.uuid === values.category);
  const customer = values.customer?.uuid;
  const infosystemUuid = values.infosystem?.uuid;
  const key = `${customer}:${infosystemUuid || ''}:${category?.uuid}`;
  const capacity = useQuery({
    queryKey: ['ForecastCapacity', infosystemUuid, category?.uuid],
    queryFn: () =>
      infosystemsCapacityRetrieve({
        path: { uuid: infosystemUuid },
        query: { category: category.uuid },
      }).then((response) => response.data),
    enabled: Boolean(infosystemUuid && category && !drafts.current[key]),
  });
  if (!customer) {
    return (
      <NoResult
        icon={<BuildingsIcon weight="bold" size={24} />}
        title={translate('Choose an organization')}
        message={translate(
          'Choose the organization to price for. An infosystem is optional: its environments start the forecast from what they run on today.',
        )}
        noAction
      />
    );
  }
  if (!category) {
    return null;
  }
  const render = (initial: ForecastEnvironment[]) => (
    <ForecastQuote
      key={key}
      values={values}
      category={category}
      initialEnvironments={drafts.current[key] || initial}
      onEdit={(environments) => {
        drafts.current[key] = environments;
      }}
    />
  );
  if (!infosystemUuid || drafts.current[key]) {
    return render([newEnvironment(translate('Production'))]);
  }
  return (
    <QueryState
      query={capacity}
      errorTitle={translate('Could not load what the infosystem runs on')}
    >
      {() => {
        const initial = environmentsFromCapacity(capacity.data.environments);
        return render(
          initial.length ? initial : [newEnvironment(translate('Production'))],
        );
      }}
    </QueryState>
  );
};

/**
 * How the cost of running environments grows over the years: each sized in
 * raw capacity with its own yearly growth, priced on the offerings of a
 * category the organization may order, side by side.
 */
export const CapacityForecast: FC = () => {
  const { params } = useRoute();
  const infosystemUuid = params.get('infosystem') ?? undefined;
  const categories = useSizedCategories();
  const drafts = useRef<Record<string, ForecastEnvironment[]>>({});
  const infosystem = useQuery({
    queryKey: ['ForecastInfosystem', infosystemUuid],
    queryFn: () =>
      infosystemsRetrieve({
        path: { uuid: infosystemUuid },
      }).then((response) => response.data),
    enabled: Boolean(infosystemUuid),
  });
  const initialValues = useMemo<Inputs>(() => {
    const list = categories.data || [];
    const category =
      list.find((item) => item.default_vm_category) || list[0] || undefined;
    const found = infosystem.data;
    return {
      customer: found
        ? { uuid: found.customer, name: found.customer_name }
        : null,
      infosystem: found
        ? { uuid: found.uuid, name: found.name, customer: found.customer }
        : null,
      category: category?.uuid,
      horizon: '5',
    };
  }, [categories.data, infosystem.data]);
  if (categories.isLoading || (infosystemUuid && infosystem.isLoading)) {
    return <LoadingSpinner />;
  }
  if (categories.error) {
    return <LoadingErred loadData={categories.refetch} />;
  }
  if (!categories.data?.length) {
    return (
      <Card>
        <CardContent>
          <NoResult
            icon={<SquaresFourIcon weight="bold" size={24} />}
            title={translate('No categories to size')}
            message={translate(
              'No marketplace category has components to size.',
            )}
            noAction
          />
        </CardContent>
      </Card>
    );
  }
  return (
    <Form<Inputs>
      onSubmit={() => undefined}
      initialValues={initialValues}
      render={({ values }) => (
        <div className="flex flex-col gap-5">
          <InputFields categories={categories.data} />
          <ForecastStart
            values={values}
            categories={categories.data}
            drafts={drafts}
          />
        </div>
      )}
    />
  );
};
