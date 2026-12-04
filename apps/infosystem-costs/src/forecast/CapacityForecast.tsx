import { ChartLineUpIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FC, useMemo, useRef, useState } from 'react';
import { Form } from 'react-final-form';
import { ChartSpecView } from 'waldur-charts';
import { AsyncSelectGroup, SelectGroup } from 'waldur-form';
import { formatDate, translate } from 'waldur-i18n-runtime';
import { formatSizing, LoadingErred } from 'waldur-infosystem';
import {
  CapacityQuote,
  CategoryComponent,
  ChartSpec,
  Infosystem,
  infosystemsCapacityRetrieve,
  infosystemsRetrieve,
  infosystemTemplatesCapacityQuote,
  marketplaceCategoriesList,
} from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import { useShellTheme } from 'waldur-shell';
import { Column, Table as RowsTable, useRowsTable } from 'waldur-table';
import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Input,
  LoadingSpinner,
  NativeSelect,
  NumberInput,
  StatCardGrid,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useDebouncedValue,
} from 'waldur-ui';

import { infosystemAutocomplete } from '../calculator/autocompletes';
import { useRoute } from '../router';
import { defaultCurrency } from '../runtime';

import {
  firstYearMonthly,
  forecastCosts,
  ForecastCosts,
  ForecastEnvironment,
  forecastSizings,
  hasCapacity,
  MAX_YEARS,
  environmentsFromCapacity,
  newEnvironment,
  offeringProblem,
  sizingInYear,
  yearsOf,
} from './model';

type InfosystemRef = Pick<Infosystem, 'uuid' | 'name' | 'customer'>;

interface Inputs {
  infosystem?: InfosystemRef | null;
  category?: string;
  horizon: string;
}

interface ForecastCategory {
  uuid: string;
  title: string;
  default_vm_category?: boolean;
  components: CategoryComponent[];
}

const money = (value?: number | null) =>
  value === null || value === undefined ? '—' : defaultCurrency(value);

const getYearLabel = (year: number) => translate('Year {year}', { year });

const useCategories = () =>
  useQuery({
    queryKey: ['CapacityForecastCategories'],
    queryFn: () =>
      marketplaceCategoriesList({
        query: {
          field: ['uuid', 'title', 'components', 'default_vm_category'],
          page_size: 100,
        },
      }).then((response) =>
        // Only a category with components can be sized in raw capacity.
        (response.data as ForecastCategory[]).filter(
          (category) => category.components?.length,
        ),
      ),
  });

/**
 * The environments being forecast, edited in place: a name, and for each of
 * the category's components the first year's amount and its yearly growth.
 */
const EnvironmentsEditor: FC<{
  environments: ForecastEnvironment[];
  components: CategoryComponent[];
  onChange(environments: ForecastEnvironment[]): void;
}> = ({ environments, components, onChange }) => {
  const update = (id: string, change: Partial<ForecastEnvironment>) =>
    onChange(
      environments.map((environment) =>
        environment.id === id ? { ...environment, ...change } : environment,
      ),
    );
  const setNumber = (
    environment: ForecastEnvironment,
    field: 'amounts' | 'growth',
    type: string,
    value: number | string,
  ) =>
    update(environment.id, {
      [field]: {
        ...environment[field],
        [type]: Math.max(Number(value) || 0, 0),
      },
    });
  return (
    <div className="flex flex-col gap-3">
      <Table density="compact">
        <TableHeader>
          <TableRow>
            <TableHead>{translate('Environment')}</TableHead>
            {components.map((component) => (
              <TableHead key={component.type}>{component.name}</TableHead>
            ))}
            <TableHead>
              <span className="sr-only">{translate('Actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {environments.map((environment) => (
            <TableRow
              key={environment.id}
              hoverable={false}
              data-testid="forecast-environment"
            >
              <TableCell className="align-top">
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
                        setNumber(environment, 'amounts', component.type, value)
                      }
                    />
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
                      value={environment.growth[component.type] ?? 0}
                      unit={translate('% a year')}
                      onValueChange={(value) =>
                        setNumber(environment, 'growth', component.type, value)
                      }
                    />
                  </div>
                </TableCell>
              ))}
              <TableCell className="align-top">
                <BaseButton
                  variant="tertiary"
                  size="sm"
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
          variant="tertiary"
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
    </div>
  );
};

interface ForecastRow {
  id: string;
  name: string;
  /** The capacity it needs each year, in words; empty for the total rows. */
  sizings: string[];
  values: (number | null)[];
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
      total: costs.total,
      kind: 'total',
    },
    {
      id: 'cumulative',
      name: translate('Cumulative'),
      sizings: [],
      values: costs.cumulative,
      total: null,
      kind: 'cumulative',
    },
  ];
};

const ForecastTable: FC<{ rows: ForecastRow[]; horizon: number }> = ({
  rows,
  horizon,
}) => {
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
        render: ({ row }) => (
          <span className={cn(row.kind !== 'environment' && 'font-semibold')}>
            {row.name}
          </span>
        ),
      },
      ...yearsOf(horizon).map((year, index): Column<ForecastRow> => ({
        title: getYearLabel(year),
        render: ({ row }) => (
          <div>
            <div className={cn(row.kind !== 'environment' && 'font-semibold')}>
              {row.values[index] === null ? (
                <span className="text-danger">{translate('Not covered')}</span>
              ) : (
                money(row.values[index])
              )}
            </div>
            {row.sizings[index] && (
              <div className="text-xs text-tertiary">{row.sizings[index]}</div>
            )}
          </div>
        ),
      })),
      {
        title: translate('Total'),
        render: ({ row }) => (
          <span className="font-semibold">{money(row.total)}</span>
        ),
      },
    ],
    [horizon],
  );
  return (
    <RowsTable<ForecastRow>
      {...tableProps}
      columns={columns}
      rowKey="id"
      title={translate('Cost per year')}
      verboseName={translate('environments')}
      hasQuery={false}
      hasPagination={false}
      placeholderHasRetry={false}
      enableExport
    />
  );
};

const forecastCharts = (
  costs: ForecastCosts,
  environments: ForecastEnvironment[],
  horizon: number,
): ChartSpec[] => {
  const categories = yearsOf(horizon).map(getYearLabel);
  return [
    {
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
        labels: costs.byEnvironment[environment.id].map((value) =>
          money(value),
        ),
      })),
    },
    {
      chart_type: 'line',
      title: translate('Cumulative cost'),
      x: { type: 'category', categories },
      y: { type: 'value', min: 0 },
      series: [
        {
          name: translate('Cumulative'),
          points: categories.map((year, index) => [
            year,
            costs.cumulative[index],
          ]),
          labels: costs.cumulative.map((value) => money(value)),
        },
      ],
    },
  ];
};

const ForecastResults: FC<{
  quote: CapacityQuote;
  environments: ForecastEnvironment[];
  components: CategoryComponent[];
  horizon: number;
}> = ({ quote, environments, components, horizon }) => {
  const { theme } = useShellTheme();
  const [chosen, setChosen] = useState<string>();
  const offering =
    quote.offerings.find((item) => item.offering_uuid === chosen) ||
    quote.offerings.find((item) => item.complete) ||
    quote.offerings[0];
  const costs = useMemo(
    () => forecastCosts(offering, environments, horizon),
    [offering, environments, horizon],
  );
  const rows = useMemo(
    () => forecastRows(costs, environments, components, horizon),
    [costs, environments, components, horizon],
  );
  const charts = useMemo(
    () => forecastCharts(costs, environments, horizon),
    [costs, environments, horizon],
  );
  if (!quote.offerings.length) {
    return (
      <p className="text-tertiary">
        {translate(
          'The organization cannot order any offering of this category.',
        )}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="max-w-3xl">
        <NativeSelect
          aria-label={translate('Offering')}
          value={offering?.offering_uuid || ''}
          onChange={(event) => setChosen(event.target.value)}
        >
          {quote.offerings.map((item) => (
            <option
              key={item.offering_uuid}
              value={item.offering_uuid}
              disabled={!item.complete}
            >
              {item.complete
                ? `${item.offering_name} · ${item.provider_name} · ${translate(
                    '{price} / month in year 1',
                    { price: money(firstYearMonthly(item)) },
                  )}`
                : `${item.offering_name} · ${item.provider_name} — ${offeringProblem(item)}`}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <StatCardGrid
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
              label: translate('Total over {count} years', { count: horizon }),
              value: money(costs.total),
            },
          ]}
        />
        <p className="mb-0 text-sm text-tertiary">
          {translate(
            "Today's marketplace prices as of {date}, net (excluding VAT), applied to every year.",
            { date: formatDate(new Date()) },
          )}
        </p>
        {!costs.complete && (
          <p className="mb-0 text-warning">
            {translate(
              'No plan of this offering covers some environments: the totals leave them out.',
            )}
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {charts.map((spec) => (
          <Card key={spec.title}>
            <CardContent>
              <ChartSpecView spec={spec} theme={theme} height={280} />
            </CardContent>
          </Card>
        ))}
      </div>
      <ForecastTable rows={rows} horizon={horizon} />
    </div>
  );
};

const InputFields: FC<{ categories: ForecastCategory[] }> = ({
  categories,
}) => {
  const loadInfosystems = useMemo(() => infosystemAutocomplete(), []);
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-x-5">
      <div className="md:col-span-2">
        <AsyncSelectGroup
          name="infosystem"
          label={translate('Infosystem')}
          description={translate(
            'Its environments start from what they run on today.',
          )}
          loadOptions={loadInfosystems}
          defaultOptions
          getOptionValue={(option) => option.uuid}
          getOptionLabel={(option) => option.name || option.uuid}
          noOptionsMessage={() => translate('No infosystems found')}
          isClearable={false}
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
      />
    </div>
  );
};

/** What the inputs ask the backend to price, once they settle. */
const ForecastQuote: FC<{
  values: Inputs;
  category: ForecastCategory;
  initialEnvironments: ForecastEnvironment[];
}> = ({ values, category, initialEnvironments }) => {
  const components = useMemo(() => category.components || [], [category]);
  const [environments, setEnvironments] = useState<ForecastEnvironment[]>(() =>
    initialEnvironments.length
      ? initialEnvironments
      : [newEnvironment(translate('Production'))],
  );
  const horizon = Number(values.horizon) || 1;
  const request = useMemo(
    () =>
      values.infosystem?.customer && hasCapacity(environments)
        ? {
            customer: values.infosystem.customer,
            category: category.uuid,
            sizings: forecastSizings(
              environments,
              components.map((component) => component.type),
              horizon,
            ),
          }
        : null,
    [values.infosystem, category, components, environments, horizon],
  );
  const debounced = useDebouncedValue(request, 400);
  const quote = useQuery({
    queryKey: ['CapacityForecastQuote', debounced],
    queryFn: () =>
      infosystemTemplatesCapacityQuote({ body: debounced }).then(
        (response) => response.data,
      ),
    enabled: Boolean(debounced),
    placeholderData: keepPreviousData,
  });
  // The prices on screen are for other inputs while the new ones are asked
  // for, or while the inputs still settle.
  const updating = debounced !== request || quote.isPlaceholderData;
  return (
    <div className="flex flex-col gap-5">
      <EnvironmentsEditor
        environments={environments}
        components={components}
        onChange={setEnvironments}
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
        // Pricing takes a few seconds: the last prices stay, dimmed, until
        // the new ones arrive.
        <div
          aria-busy={updating}
          className={cn('flex flex-col gap-2', updating && 'opacity-60')}
        >
          {updating && (
            <p className="mb-0 text-sm text-tertiary" role="status">
              {translate('Updating prices…')}
            </p>
          )}
          <ForecastResults
            quote={quote.data}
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
 * The infosystem's environments as they run today, in the chosen
 * category's components: where the forecast starts. A new infosystem or
 * category starts the environments over.
 */
const ForecastStart: FC<{
  values: Inputs;
  categories: ForecastCategory[];
}> = ({ values, categories }) => {
  const category = categories.find((item) => item.uuid === values.category);
  const infosystemUuid = values.infosystem?.uuid;
  const capacity = useQuery({
    queryKey: ['ForecastCapacity', infosystemUuid, category?.uuid],
    queryFn: () =>
      infosystemsCapacityRetrieve({
        path: { uuid: infosystemUuid },
        query: { category: category.uuid },
      }).then((response) => response.data),
    enabled: Boolean(infosystemUuid && category),
  });
  if (!infosystemUuid) {
    return (
      <p className="text-tertiary">
        {translate(
          'Choose an infosystem: its environments and what they run on today are where the forecast starts.',
        )}
      </p>
    );
  }
  if (!category) {
    return null;
  }
  return (
    <QueryState
      query={capacity}
      errorTitle={translate('Could not load what the infosystem runs on')}
    >
      {() => (
        <ForecastQuote
          key={`${infosystemUuid}:${category.uuid}`}
          values={values}
          category={category}
          initialEnvironments={environmentsFromCapacity(
            capacity.data.environments,
          )}
        />
      )}
    </QueryState>
  );
};

/**
 * How the cost of running environments grows over the years: each sized in
 * raw capacity with its own yearly growth, priced on the offerings of a
 * category the organization may order, as today's prices.
 */
export const CapacityForecast: FC = () => {
  const { params } = useRoute();
  const infosystemUuid = params.get('infosystem') ?? undefined;
  const categories = useCategories();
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
    return {
      infosystem: infosystem.data
        ? {
            uuid: infosystem.data.uuid,
            name: infosystem.data.name,
            customer: infosystem.data.customer,
          }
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
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ChartLineUpIcon weight="bold" />
          {translate('Capacity forecast')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {categories.data?.length ? (
          <Form<Inputs>
            onSubmit={() => undefined}
            initialValues={initialValues}
            render={({ values }) => (
              <div className="flex flex-col gap-5">
                <InputFields categories={categories.data} />
                <ForecastStart values={values} categories={categories.data} />
              </div>
            )}
          />
        ) : (
          <p className="text-tertiary">
            {translate('No marketplace category has components to size.')}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
