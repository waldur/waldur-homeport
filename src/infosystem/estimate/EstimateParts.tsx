import { CircleNotchIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  Estimate,
  EstimateIncluded,
  EstimateShared,
  EstimateNotEstimated,
  EstimateOneOffLine,
  EstimateResource,
  infosystemComponentsList,
  projectsList,
} from 'waldur-js-client';

import {
  AccordionCard,
  AlertItem,
  Badge,
  FormLabel,
  HelpIcon,
  NativeSelect,
  Tooltip,
} from 'waldur-ui';

import { STALE_TIME } from '@/core/constants';
import {
  formatLongDate,
  formatMonth,
  parseCalendarDate,
} from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

import { formatAlsoUsedBy, SharedFrom } from '../references';

import { formatMonthlyEffect, signed } from './ResourcePanels';
import { describeUsagePrices, getUsageAdded } from './scenario';

export const isPriceConcealed = () =>
  isFeatureVisible(MarketplaceFeatures.conceal_prices);

export const useAllComponents = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['InfosystemPlanComponents', infosystemUuid],
    queryFn: () =>
      infosystemComponentsList({
        query: { infosystem_uuid: infosystemUuid, page_size: 200 },
      }).then((response) => response.data),
  });

/** The organization's projects, for an addition to an infosystem that has
 * no project of its own. */
export const useCustomerProjects = (customerUuid: string, enabled: boolean) =>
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

/**
 * What the scenario does to the monthly bill, "+€203.00 / month", with the
 * usage prices of what it adds in a tooltip when usage is billed on top.
 */
export const ScenarioEffect: FC<{
  difference: string | number;
  resources: EstimateResource[];
}> = ({ difference, resources }) => {
  const usage = getUsageAdded(resources);
  const text = formatMonthlyEffect(difference, usage.length > 0);
  if (!usage.length) return <>{text}</>;
  return (
    <Tooltip label={describeUsagePrices(usage)}>
      <span
        className="underline decoration-dotted underline-offset-4"
        data-testid="scenario-effect"
      >
        {text}
      </span>
    </Tooltip>
  );
};

/** The tile of one figure: the value after the changes, what it is now and
 * the difference beneath. A change billed by usage alone is not "No
 * change". */
const figureTile = (label: string, figures: Figures, plusUsage = false) => {
  const moved = Number(figures.difference) !== 0;
  return {
    label,
    value: defaultCurrency(moved ? figures.changed : figures.current),
    footer:
      moved || plusUsage ? (
        <span className="inline-flex flex-wrap items-center gap-2">
          {translate('Now {amount}', {
            amount: defaultCurrency(figures.current),
          })}
          {moved ? (
            <Badge
              variant={Number(figures.difference) > 0 ? 'danger' : 'success'}
            >
              {signed(figures.difference)}
            </Badge>
          ) : null}
          {plusUsage ? (
            <Badge variant="neutral">
              {moved ? translate('plus usage') : translate('Billed by usage')}
            </Badge>
          ) : null}
        </span>
      ) : (
        translate('No change')
      ),
  };
};

export const sumOf = (estimate: Estimate): Figures => {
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

/** The infosystem's monthly and yearly cost after the changes, and the
 * one-off charges; a project member sees the part in their projects. */
export const getCostTiles = (estimate: Estimate, month: string) => {
  const own = estimate.infosystem_monthly;
  const plusUsage = getUsageAdded(estimate.resources).length > 0;
  return [
    figureTile(
      own
        ? translate('Cost of this infosystem in {month}', {
            month: formatMonthOf(month),
          })
        : translate('Cost of this infosystem in your projects in {month}', {
            month: formatMonthOf(month),
          }),
      own || sumOf(estimate),
      plusUsage,
    ),
    estimate.infosystem_yearly &&
      figureTile(translate('Yearly'), estimate.infosystem_yearly, plusUsage),
    {
      label: translate('One-off'),
      value: defaultCurrency(estimate.one_off),
      footer: translate('Charged once, on ordering or switching'),
    },
  ].filter(Boolean);
};

/** The month the scenario is priced for, with why it matters. */
export const MonthSelect: FC<{
  months: string[];
  month: string;
  setMonth(month: string): void;
}> = ({ months, month, setMonth }) => (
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
  </div>
);

/** "Recalculating..." while a newer scenario is priced. */
export const Recalculating: FC<{ active: boolean }> = ({ active }) => (
  <span
    className={`flex items-center gap-1 text-sm text-tertiary ${active ? '' : 'invisible'}`}
    aria-live="polite"
  >
    <CircleNotchIcon className="animate-spin" aria-hidden weight="bold" />
    {active ? translate('Recalculating...') : ''}
  </span>
);

// The value is a calendar date, the first of a month: read it without a
// time zone, so it never shifts to the last day of the month before.
const formatStartDate = (value: string) =>
  formatLongDate(parseCalendarDate(value));

export const formatMonthOf = (value: string) =>
  formatMonth(parseCalendarDate(value));

/** What the figures leave out or move beyond this infosystem. */
export const SummaryNotes: FC<{ estimate: Estimate; concealed: boolean }> = ({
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
export const NotIncluded: FC<{ estimate: Estimate; concealed: boolean }> = ({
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

/**
 * The components shared between infosystems: those this one uses from
 * another, which cost nothing here as their owner pays for them, and its own
 * that others use, whose cost is counted here only.
 */
export const SharedComponents: FC<{ estimate: Estimate }> = ({ estimate }) => {
  const included = estimate.included ?? [];
  const shared = estimate.shared ?? [];
  const includedColumns = useMemo<Column<EstimateIncluded>[]>(
    () => [
      {
        title: translate('Component'),
        render: ({ row }) => row.component_name,
      },
      {
        title: translate('Included in'),
        render: ({ row }) => (
          <SharedFrom
            infosystemUuid={row.owner_infosystem_uuid}
            infosystemName={row.owner_infosystem_name}
            componentName={row.owner_component_name}
            broken={row.broken}
            showComponent
          />
        ),
      },
      {
        title: translate('Monthly cost here'),
        render: () => translate('None: paid by its owner'),
      },
    ],
    [],
  );
  const sharedColumns = useMemo<Column<EstimateShared>[]>(
    () => [
      {
        title: translate('Component'),
        render: ({ row }) => row.component_name,
      },
      {
        title: translate('Shared with'),
        render: ({ row }) =>
          formatAlsoUsedBy(
            row.used_by,
            Math.max(0, row.used_by_count - row.used_by.length),
          ),
      },
    ],
    [],
  );
  const count = included.length + shared.length;
  if (!count) return null;
  return (
    <AccordionCard
      title={translate('Shared components ({count})', { count })}
      subtitle={translate(
        'A component shared between infosystems is priced in the infosystem that owns it only.',
      )}
      data-testid="shared-components"
    >
      <div className="flex flex-col gap-4">
        {included.length > 0 && (
          <SimpleTable<EstimateIncluded>
            columns={includedColumns}
            rows={included}
            rowKey="component_uuid"
          />
        )}
        {shared.length > 0 && (
          <SimpleTable<EstimateShared>
            columns={sharedColumns}
            rows={shared}
            rowKey="component_uuid"
          />
        )}
      </div>
    </AccordionCard>
  );
};

export const CostsRefused: FC<{ reason: string }> = ({ reason }) => (
  <AlertItem variant="info" type="floating" title={reason} />
);
