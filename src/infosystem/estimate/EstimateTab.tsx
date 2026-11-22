import {
  ArrowCounterClockwiseIcon,
  CircleNotchIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useCallback, useMemo, useState } from 'react';
import {
  Estimate,
  EstimateNotEstimated,
  EstimateOneOffLine,
  Infosystem,
  infosystemComponentsList,
  projectsList,
} from 'waldur-js-client';

import {
  AccordionCard,
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  EmptyState,
  FormLabel,
  HelpIcon,
  NativeSelect,
  StatCardGrid,
} from 'waldur-ui';

import { STALE_TIME } from '@/core/constants';
import {
  formatLongDate,
  formatMonth,
  parseCalendarDate,
} from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

import { BillOfMaterials } from './BillOfMaterials';
import { signed } from './ResourcePanels';
import {
  Addition,
  countChanges,
  EMPTY_SCENARIO,
  ResourceEdit,
  Scenario,
} from './scenario';
import {
  ScenarioError,
  useMonthOptions,
  useScenarioEstimate,
} from './useScenarioEstimate';

const useAllComponents = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['InfosystemPlanComponents', infosystemUuid],
    queryFn: () =>
      infosystemComponentsList({
        query: { infosystem_uuid: infosystemUuid, page_size: 200 },
      }).then((response) => response.data),
  });

/** The organization's projects, for an addition to an infosystem that has
 * no project of its own. */
const useCustomerProjects = (customerUuid: string, enabled: boolean) =>
  useQuery({
    queryKey: ['InfosystemCustomerProjects', customerUuid],
    queryFn: () =>
      projectsList({
        query: {
          customer: [customerUuid],
          field: ['uuid', 'name'],
          o: ['name'],
          page_size: 200,
        },
      }).then((response) => response.data),
    enabled,
    staleTime: STALE_TIME,
  });

interface Figures {
  current: string;
  changed: string;
  difference: string;
}

/** The tile of one figure: the value after the changes, what it is now and
 * the difference beneath. */
const figureTile = (label: string, figures: Figures) => {
  const moved = Number(figures.difference) !== 0;
  return {
    label,
    value: defaultCurrency(moved ? figures.changed : figures.current),
    footer: moved ? (
      <span className="inline-flex flex-wrap items-center gap-2">
        {translate('Now {amount}', {
          amount: defaultCurrency(figures.current),
        })}
        <Badge variant={Number(figures.difference) > 0 ? 'danger' : 'success'}>
          {signed(figures.difference)}
        </Badge>
      </span>
    ) : (
      translate('No change')
    ),
  };
};

const sumOf = (estimate: Estimate): Figures => {
  const current = estimate.resources.reduce(
    (sum, entry) => sum + Number(entry.current),
    0,
  );
  const changed = estimate.resources.reduce(
    (sum, entry) => sum + Number(entry.changed),
    0,
  );
  return {
    current: String(current),
    changed: String(changed),
    difference: String(changed - current),
  };
};

interface SummaryBarProps {
  estimate: Estimate;
  months: string[];
  month: string;
  setMonth(month: string): void;
  changes: number;
  onReset(): void;
  isRecalculating: boolean;
  error?: ScenarioError;
  concealed: boolean;
}

const SummaryBar: FC<SummaryBarProps> = ({
  estimate,
  months,
  month,
  setMonth,
  changes,
  onReset,
  isRecalculating,
  error,
  concealed,
}) => {
  // A project member who does not see every resource of the infosystem is
  // shown the part in their projects.
  const own = estimate.infosystem_monthly;
  const stats = concealed
    ? []
    : [
        figureTile(
          own
            ? translate('Cost of this infosystem in {month}', {
                month: formatMonthOf(month),
              })
            : translate('Cost of this infosystem in your projects in {month}', {
                month: formatMonthOf(month),
              }),
          own || sumOf(estimate),
        ),
        estimate.infosystem_yearly &&
          figureTile(translate('Yearly'), estimate.infosystem_yearly),
        {
          label: translate('One-off'),
          value: defaultCurrency(estimate.one_off),
          footer: translate('Charged once, on ordering or switching'),
        },
      ].filter(Boolean);
  return (
    // The page colour above the card hides the rows scrolling under it.
    <div
      className="sticky top-[var(--layout-sticky-top,0px)] z-10 -mt-4 pt-4 pb-2 bg-page flex flex-col gap-3"
      data-testid="estimate-summary"
    >
      {concealed ? (
        <AlertItem
          variant="info"
          type="floating"
          title={translate('Prices are hidden on this portal.')}
        />
      ) : (
        <StatCardGrid stats={stats} size="sm" spaceless />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <FormLabel htmlFor="estimate-month" className="mb-0">
          {translate('Changes take effect on')}
        </FormLabel>
        <NativeSelect
          id="estimate-month"
          size="sm"
          fit
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        >
          {months.map((value) => (
            <option key={value} value={value}>
              {formatStartDate(value)}
            </option>
          ))}
        </NativeSelect>
        <HelpIcon
          aria-label={translate('About this date')}
          label={translate(
            'The scenario is priced as the bill of that month, as if every change took effect on its first day. The month matters because prices per day depend on its number of days, prices a provider has scheduled for that month apply, and quarterly or yearly charges fall in particular months. The current month is already billed, so the earliest date is the first of next month.',
          )}
        />
        <span className="text-sm" data-testid="estimate-changes-count">
          {changes === 1
            ? translate('1 change')
            : translate('{count} changes', { count: changes })}
        </span>
        <BaseButton
          size="sm"
          variant="tertiary"
          label={translate('Reset')}
          iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
          onClick={onReset}
          disabled={!changes}
          disabledReason={translate('Nothing has been changed yet.')}
        />
        <span
          className={`flex items-center gap-1 text-sm text-tertiary ${isRecalculating ? '' : 'invisible'}`}
          aria-live="polite"
        >
          <CircleNotchIcon className="animate-spin" aria-hidden weight="bold" />
          {isRecalculating ? translate('Recalculating...') : ''}
        </span>
      </div>
      {error && !error.owner && (
        <AlertItem
          variant="error"
          type="floating"
          title={translate('Unable to price this scenario.')}
          body={error.messages.join(' ') || undefined}
        />
      )}
    </div>
  );
};

// The value is a calendar date, the first of a month: read it without a
// time zone, so it never shifts to the last day of the month before.
const formatStartDate = (value: string) =>
  formatLongDate(parseCalendarDate(value));

const formatMonthOf = (value: string) => formatMonth(parseCalendarDate(value));

/** What the figures leave out or move beyond this infosystem. */
const SummaryNotes: FC<{ estimate: Estimate; concealed: boolean }> = ({
  estimate,
  concealed,
}) => {
  if (concealed) return null;
  const other = Number(estimate.other_resources_monthly_difference || 0);
  const unpriced = estimate.resources.filter(
    (entry) => entry.unpriced && entry.status !== 'removed',
  ).length;
  return (
    <>
      {unpriced > 0 && (
        <AlertItem
          variant="warning"
          type="floating"
          title={
            unpriced === 1
              ? translate(
                  'One resource is on a plan with no price, so these figures count it as free.',
                )
              : translate(
                  '{count} resources are on plans with no price, so these figures count them as free.',
                  { count: unpriced },
                )
          }
        />
      )}
      {other !== 0 && estimate.other_resources_monthly_difference !== null && (
        <AlertItem
          variant="info"
          type="floating"
          title={translate(
            'Effect on other resources of the organization (shared volume discounts): {amount} a month',
            { amount: signed(other) },
          )}
        />
      )}
    </>
  );
};

/** Usage-based components and one-off charges, which the monthly figures
 * leave out. */
const NotIncluded: FC<{ estimate: Estimate; concealed: boolean }> = ({
  estimate,
  concealed,
}) => {
  const notEstimatedColumns = useMemo<Column<EstimateNotEstimated>[]>(
    () => [
      { title: translate('Resource'), render: ({ row }) => row.resource_name },
      {
        title: translate('Component'),
        render: ({ row }) => row.component_type,
      },
      ...(concealed
        ? []
        : [
            {
              title: translate('Unit price'),
              render: ({ row }) => defaultCurrency(row.unit_price),
            },
          ]),
      { title: translate('Reason'), render: ({ row }) => row.reason },
    ],
    [concealed],
  );
  const oneOffColumns = useMemo<Column<EstimateOneOffLine>[]>(
    () => [
      { title: translate('Resource'), render: ({ row }) => row.resource_name },
      {
        title: translate('Component'),
        render: ({ row }) => row.component_type,
      },
      {
        title: translate('Price'),
        render: ({ row }) => defaultCurrency(row.price),
      },
    ],
    [],
  );
  const count = estimate.not_estimated.length + estimate.one_off_lines.length;
  if (!count) return null;
  return (
    <AccordionCard
      title={translate('Not included in the monthly figures ({count})', {
        count,
      })}
      subtitle={translate(
        'Usage-based components are billed as usage is reported; one-off charges are billed once.',
      )}
    >
      <div className="flex flex-col gap-4">
        {estimate.not_estimated.length > 0 && (
          <SimpleTable<EstimateNotEstimated>
            columns={notEstimatedColumns}
            rows={estimate.not_estimated}
          />
        )}
        {!concealed && estimate.one_off_lines.length > 0 && (
          <SimpleTable<EstimateOneOffLine>
            columns={oneOffColumns}
            rows={estimate.one_off_lines}
          />
        )}
      </div>
    </AccordionCard>
  );
};

const CostsRefused: FC<{ reason: string }> = ({ reason }) => (
  <AlertItem variant="info" type="floating" title={reason} />
);

/**
 * The infosystem's parts and what each costs, with a what-if on them:
 * resize, switch plan, remove, or add, priced as the invoice would bill it.
 * Nothing is ordered or saved, so anyone who may see the costs may try it.
 */
export const EstimateTab: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const months = useMonthOptions();
  const [month, setMonth] = useState(months[0]);
  const [scenario, setScenario] = useState<Scenario>(EMPTY_SCENARIO);
  const { data: components = [] } = useAllComponents(infosystem.uuid);
  const result = useScenarioEstimate(
    infosystem.uuid,
    scenario,
    month,
    infosystem.project,
  );
  const { estimate, defaultProject } = result;
  const { data: projects } = useCustomerProjects(
    infosystem.customer,
    !infosystem.project,
  );

  const setEdit = useCallback(
    (uuid: string, edit: ResourceEdit | undefined) =>
      setScenario((current) => {
        const edits = { ...current.edits };
        if (edit) edits[uuid] = edit;
        else delete edits[uuid];
        return { ...current, edits };
      }),
    [],
  );
  const setAdditions = useCallback(
    (update: (additions: Addition[]) => Addition[]) =>
      setScenario((current) => ({
        ...current,
        additions: update(current.additions),
      })),
    [],
  );

  if (result.isLoading) return <LoadingSpinner />;
  if (!estimate) {
    if (result.refusal) return <CostsRefused reason={result.refusal} />;
    return <LoadingErred loadData={result.refetch} />;
  }
  const concealed = isFeatureVisible(MarketplaceFeatures.conceal_prices);
  return (
    <div className="flex flex-col gap-4">
      <SummaryBar
        estimate={estimate}
        months={months}
        month={month}
        setMonth={setMonth}
        changes={countChanges(scenario, estimate.resources)}
        onReset={() => setScenario(EMPTY_SCENARIO)}
        isRecalculating={result.isRecalculating}
        error={result.error}
        concealed={concealed}
      />
      <SummaryNotes estimate={estimate} concealed={concealed} />
      {result.refusal && <CostsRefused reason={result.refusal} />}
      <Card>
        <CardContent>
          {!estimate.resources.length &&
          !components.some((component) => component.kind !== 'external') ? (
            <EmptyState
              title={translate('Nothing to price yet')}
              message={translate(
                'Add components to this infosystem and bind resources to them to see what it costs.',
              )}
            />
          ) : (
            <BillOfMaterials
              components={components}
              resources={estimate.resources}
              additionEntries={result.additionEntries}
              scenario={scenario}
              error={result.error}
              concealed={concealed}
              projects={infosystem.project ? undefined : projects}
              defaultProject={defaultProject}
              setEdit={setEdit}
              setAdditions={setAdditions}
            />
          )}
        </CardContent>
      </Card>
      <NotIncluded estimate={estimate} concealed={concealed} />
    </div>
  );
};
