import { escape } from 'es-toolkit/compat';
import { DateTime } from 'luxon';
import {
  PublicOfferingDetails,
  marketplaceProviderResourcesOfferingRetrieve,
  marketplaceResourcesOfferingRetrieve,
  marketplacePublicOfferingsRetrieve,
  marketplaceComponentUserUsagesList,
  marketplaceComponentUsagesList,
  OfferingComponent,
  ProjectUser,
} from 'waldur-js-client';

import { buttonVariants } from 'waldur-ui';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { formatMonth, formatShortMonth, parseDate } from '@/core/dateUtils';
import { formatUsageValue } from '@/core/formatNumber';
import { lazyComponent } from '@/core/lazyComponent';
import { getChartThemeColors } from '@/dashboard/chartColors';
import { translate } from '@/i18n';
import { getBillingTypes } from '@/marketplace/common/billingTypes';
import { TENANT_TYPE } from '@/openstack/constants';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { renderFieldOrDash } from '@/table/utils';
import { VMWARE_VM } from '@/vmware/constants';

import { ComponentUsage, ComponentUserUsage } from './types';

/** Distance from the cursor point in x and y */
const TOOLTIP_OFFSET = 4;
const MAX_SHOW_ITEMS = 5;

const UNIT_CONVERSIONS: Record<string, Record<number, string>> = {
  MB: { 1024: 'GB', 1048576: 'TB' },
  GB: { 1024: 'TB' },
  KB: { 1024: 'MB', 1048576: 'GB' },
};

// Offering types whose components declare the unit a value is shown in, with
// `factor` only converting the stored amount into it: VMware and OpenStack
// tenants store RAM and disk in MiB under measured_unit "GB" and factor 1024.
// Promoting that unit again would render gigabytes as terabytes.
const OFFERING_TYPES_WITH_DISPLAY_UNITS = [TENANT_TYPE, VMWARE_VM];

export const getDisplayUnit = (
  measuredUnit: string | undefined,
  factor: number | null | undefined,
  offeringType?: string,
): string => {
  if (!measuredUnit) return '';
  if (OFFERING_TYPES_WITH_DISPLAY_UNITS.includes(offeringType)) {
    return measuredUnit;
  }
  if (!factor || factor === 1) return measuredUnit;
  return UNIT_CONVERSIONS[measuredUnit]?.[factor] ?? measuredUnit;
};

interface RowData {
  value: number;
  description: string;
  details?: Array<any>;
}

interface ReferenceLine {
  name: string;
  value: number;
  color: string;
  // Usage often sits just under the limit, so its label goes below its line
  // at the left and the limit's above its line at the right, where neither
  // covers the other or the latest bar.
  labelPosition: 'insideStartBottom' | 'insideEndTop';
}

const NICE_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

// The smallest round number at or above `value`, so an axis stretched to fit
// a reference line still ends on a readable tick.
const niceCeil = (value: number): number => {
  if (!(value > 0)) return value;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = NICE_STEPS.find((s) => s * magnitude >= value) ?? 10;
  return step * magnitude;
};

interface ChartPresentation {
  unit?: string;
  usageSeriesName?: string;
  referenceLines?: ReferenceLine[];
}

const formatChart = (
  name: string,
  color: string,
  labels: string[],
  usages: RowData[],
  limits: RowData[] = [],
  openDialog?: (details) => void,
  alwaysShowLimit: boolean = false,
  {
    unit = name,
    usageSeriesName = translate('Usage'),
    referenceLines = [],
  }: ChartPresentation = {},
) => {
  const limitSeriesName = translate('Limit');
  const unitSuffix = unit ? ` ${escape(unit)}` : '';
  const showLimitSeries = alwaysShowLimit || limits.some((l) => l.value > 0);
  // ECharts sizes the axis to the bars only, so a limit above the highest bar
  // would fall off the chart. Leave headroom for the label above the line.
  const referenceMax = referenceLines.length
    ? Math.max(...referenceLines.map((line) => line.value))
    : undefined;
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'cross',
        crossStyle: {
          color: getChartThemeColors().muted,
        },
      },
      enterable: true,
      renderMode: 'html',
      appendToBody: true,
      position: (point, _, __, ___, size) => {
        const x = point[0];
        const y = point[1];
        const tipW = size.contentSize[0];
        const tipH = size.contentSize[1];
        const viewW = size.viewSize[0];
        const viewH = size.viewSize[1];

        let pointX = x + TOOLTIP_OFFSET;
        let pointY = y + TOOLTIP_OFFSET;
        if (x + tipW > viewW) {
          pointX = x - tipW - TOOLTIP_OFFSET;
        }
        if (y + tipH > viewH) {
          pointY = y - tipH - TOOLTIP_OFFSET;
        }

        return [pointX, pointY];
      },
      formatter: (params) => {
        const date = params[0].axisValue;
        let tooltip = `<div class="mb-1"><b>${escape(date)}</b></div>`;

        params.forEach((param) => {
          const val = param.data.value;
          const description = param.data.description;
          const details: RowData['details'] = param.data.details;

          if (param.seriesName === limitSeriesName && !val) {
            return;
          }

          tooltip += `<br/>${param.marker} ${escape(param.seriesName)}: <b>${formatUsageValue(val, true, 2)}</b>${unitSuffix}`;
          if (description) {
            tooltip += ` (${escape(description)})`;
          }

          if (details?.length) {
            tooltip += `<br/><div class="mt-1.5 underline"><b>${translate('Details')}:</b></div>`;
            tooltip += `<ul class="mb-0">`;
            const hasMoreBtn =
              details.length > MAX_SHOW_ITEMS + 1 && Boolean(openDialog);
            const len = hasMoreBtn ? MAX_SHOW_ITEMS : Infinity;
            details.slice(0, len).forEach((d) => {
              tooltip += `<li>${escape(d.username)} - ${formatUsageValue(d.usage, true, 2)} ${escape(d.measured_unit)}</li>`;
            });
            tooltip += `</ul>`;

            if (hasMoreBtn) {
              tooltip += `<div class="text-center mt-2.5">`;
              tooltip += `<button id="see-more-btn" class="${buttonVariants({ variant: 'text-primary', size: 'sm' })}">${translate('See more')}`;
              tooltip += `<svg class="shrink-0" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 256 256"><path d="M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20Zm0,192a84,84,0,1,1,84-84A84.09,84.09,0,0,1,128,212Zm48.49-108.49a12,12,0,0,1,0,17l-40,40a12,12,0,0,1-17,0l-40-40a12,12,0,0,1,17-17L128,135l31.51-31.52A12,12,0,0,1,176.49,103.51Z"></path></svg>`;
              tooltip += `</button></div>`;

              setTimeout(() => {
                const btn = document.getElementById('see-more-btn');
                if (btn) {
                  btn.onclick = () => openDialog(details);
                }
              }, 100);
            }
          }
        });

        return tooltip;
      },
    },
    xAxis: [
      {
        type: 'category',
        data: labels,
        axisPointer: {
          type: 'shadow',
        },
      },
    ],
    yAxis: [
      {
        type: 'value',
        name,
        axisLabel: {
          formatter: (value: number) => formatUsageValue(value, true, 2),
        },
        axisLine: { show: true },
        axisTick: { show: true },
        ...(referenceMax != null
          ? {
              // Returning undefined keeps ECharts' own rounded maximum.
              max: ({ max }: { min: number; max: number }) =>
                referenceMax > max ? niceCeil(referenceMax * 1.05) : undefined,
            }
          : {}),
      },
    ],
    series: [
      ...(showLimitSeries
        ? [
            {
              type: 'bar',
              name: limitSeriesName,
              data: limits,
              color: getChartThemeColors().neutral,
              barMaxWidth: 50,
            },
          ]
        : []),
      {
        type: 'bar',
        name: usageSeriesName,
        data: usages,
        color,
        barMaxWidth: 50,
        ...(referenceLines.length
          ? {
              markLine: {
                symbol: 'none',
                silent: true,
                data: referenceLines.map((line) => ({
                  yAxis: line.value,
                  lineStyle: { color: line.color, type: 'dashed', width: 1.5 },
                  label: {
                    formatter: `${line.name}: ${formatUsageValue(line.value, true, 2)}${unit ? ` ${unit}` : ''}`,
                    color: line.color,
                    position: line.labelPosition,
                  },
                })),
              },
            }
          : {}),
      },
    ],
  };
};

const getMonthsPeriods = (months): DateTime[] => {
  const periods = [];
  for (let i = months - 1; i >= 0; i--) {
    periods.push(DateTime.now().minus({ months: i }));
  }
  return periods;
};

// Usage is stored with two decimals; rounding drops what floats add to a sum.
const sumUsage = (records: { usage?: number | string }[]) =>
  Math.round(
    records.reduce((total, { usage }) => total + Number(usage || 0), 0) * 100,
  ) / 100;

/**
 * Narrow monthly usages to the given users: each month's amount becomes the
 * sum of what they used, so bars and totals agree with the per-user rows.
 * No users means no filter. Limits belong to the resource and are kept.
 */
export const filterUsagesByUsers = <
  U extends Pick<ComponentUsage, 'billing_period'> & {
    component_type?: string;
    type?: string;
  },
  UU extends Pick<
    ComponentUserUsage,
    'username' | 'component_type' | 'billing_period'
  > & { usage?: number | string },
>(
  usages: U[],
  userUsages: UU[],
  users?: Pick<ProjectUser, 'offering_user_username'>[],
): { usages: U[]; userUsages: UU[] } => {
  if (!users?.length) {
    return { usages, userUsages };
  }
  const usernames = new Set(users.map((user) => user.offering_user_username));
  const selected = (userUsages || []).filter((usage) =>
    usernames.has(usage.username),
  );
  return {
    usages: (usages || []).map((usage) => ({
      ...usage,
      usage: sumUsage(
        selected.filter(
          (record) =>
            record.component_type === (usage.component_type || usage.type) &&
            record.billing_period === usage.billing_period,
        ),
      ),
      // Takes precedence over `usage` when set, and is the whole resource's.
      total_consumed: undefined,
    })),
    userUsages: selected,
  };
};

export const getFormattedUsages = (
  periods: DateTime[],
  usages: Pick<
    ComponentUsage,
    'billing_period' | 'description' | 'total_consumed' | 'usage'
  >[],
  userUsages: Pick<
    ComponentUserUsage,
    'component_type' | 'billing_period'
  >[] = [],
  valueSelector: (
    usage: Pick<
      ComponentUsage,
      | 'billing_period'
      | 'description'
      | 'total_consumed'
      | 'total_allocated'
      | 'usage'
    >,
  ) => number = (u) => u.total_consumed || u.usage,
): RowData[] => {
  return periods.map((period) => {
    const matchingUsage = usages.find(
      (usage) =>
        parseDate(usage.billing_period).toFormat('yyyy-MM') ===
        period.toFormat('yyyy-MM'),
    );

    if (matchingUsage) {
      const details = userUsages.filter(
        (usage) =>
          parseDate(usage.billing_period).toFormat('yyyy-MM') ===
          period.toFormat('yyyy-MM'),
      );

      return {
        value: valueSelector(matchingUsage) || 0,
        description: matchingUsage.description,
        details,
      };
    }

    return {
      value: 0,
      description: '',
      details: [],
    };
  });
};

export const getUsagePeriods = (
  usages: Pick<ComponentUsage, 'billing_period'>[],
  months: number = null,
) => {
  let numberOfMonths = months;
  if (!numberOfMonths) {
    // Calculate number of months from usages, if months param is not given
    const startDateUnix = Math.min(
      ...usages.map((usage) => new Date(usage.billing_period).getTime()),
    );
    const _months = parseDate(startDateUnix)
      .startOf('month')
      .diffNow()
      .as('months');
    numberOfMonths = Math.ceil(Math.abs(_months));
  }
  const periods = getMonthsPeriods(numberOfMonths);
  const labels = periods.map((date) => formatMonth(date));
  return { periods, labels };
};

/**
 * What the chart knows about the resource beyond its usage reports. Values are
 * in the stored unit, like the reports, and are scaled by the component's
 * factor together with them.
 */
export interface UsageChartContext {
  offeringType?: string;
  currentUsage?: number;
  currentLimit?: number;
}

export const getEChartOptions = (
  component: Pick<
    OfferingComponent,
    'type' | 'measured_unit' | 'billing_type'
  > &
    Partial<Pick<OfferingComponent, 'factor'>>,
  usages: any[],
  userUsages: Pick<ComponentUserUsage, 'component_type' | 'billing_period'>[],
  months: number,
  color: string,
  openDialog?: (userUsage: ComponentUserUsage[]) => void,
  { offeringType, currentUsage, currentLimit }: UsageChartContext = {},
) => {
  const factor = component.factor || 1;
  const unit = getDisplayUnit(
    component.measured_unit,
    component.factor,
    offeringType,
  );
  // A limit-based component is billed on the highest amount it held during
  // the month, which is what each monthly report carries.
  const isLimitBased = component.billing_type === 'limit';
  const { labels, periods } = getUsagePeriods(usages, months);
  const filteredUsages = usages.filter(
    (usage) => (usage.component_type || usage.type) === component.type,
  );
  const filteredUserUsages = userUsages?.filter(
    (usage) => usage.component_type === component.type,
  );

  const formattedUsages = getFormattedUsages(
    periods,
    filteredUsages,
    filteredUserUsages,
    (u) => (u.total_consumed || u.usage) / factor,
  );

  const formattedLimits = getFormattedUsages(
    periods,
    filteredUsages,
    [],
    (u) => u.total_allocated / factor,
  );

  const referenceLines: ReferenceLine[] = [];
  if (isLimitBased && currentUsage != null) {
    referenceLines.push({
      name: translate('Now'),
      value: currentUsage / factor,
      color: getChartThemeColors().notice,
      labelPosition: 'insideStartBottom',
    });
  }
  if (isLimitBased && currentLimit != null) {
    referenceLines.push({
      name: translate('Limit'),
      value: currentLimit / factor,
      color: getChartThemeColors().muted,
      labelPosition: 'insideEndTop',
    });
  }
  // Resource usage reports carry no monthly limit, so when today's limit is
  // known it is drawn as a line instead of a row of empty limit bars.
  const hasMonthlyLimits = formattedLimits.some((l) => l.value > 0);
  const alwaysShowLimit =
    isLimitBased && (currentLimit == null || hasMonthlyLimits);

  return formatChart(
    unit,
    color,
    labels,
    formattedUsages,
    formattedLimits,
    openDialog,
    alwaysShowLimit,
    {
      unit,
      usageSeriesName: isLimitBased
        ? translate('Monthly peak')
        : translate('Usage'),
      referenceLines,
    },
  );
};

export const getUsageHistoryPeriodOptions = (
  startDate = null,
  abbreviate = false,
) => {
  const now = DateTime.now();
  const start = parseDate(startDate);
  let totalMonths = Math.max(
    0,
    (now.year - start.year) * 12 + (now.month - start.month),
  );
  if (now.day >= start.day || totalMonths > 0) {
    totalMonths += 1;
  }
  const options: Array<{ value; label }> = [];
  if (totalMonths > 6) {
    options.push({
      value: 6,
      label: abbreviate
        ? translate('{month}M', { month: 6 })
        : translate('{month} months', { month: 6 }),
    });
  }
  if (totalMonths > 12) {
    options.push({
      value: 12,
      label: abbreviate
        ? translate('{month}M', { month: 12 })
        : translate('{month} months', { month: 12 }),
    });
  }
  options.push({ value: totalMonths, label: translate('From creation') });
  return options;
};

/**
 * Options for ComponentUsage.missing_usage_policy — what the backend records
 * for this component when the next billing period passes with no usage report.
 * Built lazily so that the labels pick up the active locale.
 */
export const getBillingTypeLabelOrDash = (value) =>
  renderFieldOrDash(
    getBillingTypes().find((option) => option.value === value)?.label,
  );

export const getTotalUsagePeriod = (
  usages: Pick<ComponentUsage, 'type' | 'billing_period'>[],
  component?: Pick<OfferingComponent, 'type'>,
) => {
  const dateObjects = usages
    .filter((record) => (component ? record.type === component.type : true))
    .map((record) => parseDate(record.billing_period));

  if (!dateObjects.length) return DASH_ESCAPE_CODE;

  const minDate = dateObjects.reduce((a, b) => (a < b ? a : b));
  const maxDate = dateObjects.reduce((a, b) => (a > b ? a : b));

  if (minDate.hasSame(maxDate, 'month')) {
    return formatShortMonth(minDate);
  }
  return `${formatShortMonth(minDate)} – ${formatShortMonth(maxDate)}`;
};

const getUsageBasedOfferingComponents = (components: OfferingComponent[]) => {
  return components
    .filter(
      (component) =>
        // Allow to report usage for limit-based components, as well as
        // prepaid one-time components (e.g. prepaid SLURM CPU/GPU) which
        // record usage but use the 'one' billing type.
        ['usage', 'limit'].includes(component.billing_type) ||
        component.is_prepaid,
    )
    .sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * The offering of a resource, read through the resource. A call manager who
 * reads a resource their call allocated, without any role on its project, is
 * refused that endpoint; the offering's public view serves them instead when
 * its uuid is known.
 */
export const retrieveResourceOffering = async (
  resource_uuid: string,
  offering_uuid?: string,
): Promise<PublicOfferingDetails> => {
  try {
    return (
      await marketplaceResourcesOfferingRetrieve({
        path: { uuid: resource_uuid },
      })
    ).data;
  } catch (error) {
    if (offering_uuid && error?.response?.status === 404) {
      return (
        await marketplacePublicOfferingsRetrieve({
          path: { uuid: offering_uuid },
        })
      ).data;
    }
    throw error;
  }
};

export const getComponentsAndUsages = async (
  resource_uuid: string,
  months: number,
  // Provider-side roles read the offering through the provider endpoint; the
  // consumer one answers them with 404.
  {
    providerView = false,
    offeringUuid,
  }: { providerView?: boolean; offeringUuid?: string } = {},
) => {
  if (!resource_uuid) {
    return { components: null, usages: null, userUsages: null };
  }

  let offering: PublicOfferingDetails;
  try {
    offering = providerView
      ? (
          await marketplaceProviderResourcesOfferingRetrieve({
            path: { uuid: resource_uuid },
          })
        ).data
      : await retrieveResourceOffering(resource_uuid, offeringUuid);
  } catch (error) {
    if (error?.response?.status === 404) {
      return { components: [], usages: [], userUsages: [] };
    }
    throw new Error(`Error while getting offering, ${error.message}`);
  }

  const components = getUsageBasedOfferingComponents(offering.components);
  const offeringType = offering.type;

  const date_after = months
    ? DateTime.now().startOf('month').minus({ months }).toFormat('yyyy-MM-dd')
    : undefined;

  try {
    const usages = await getAllPages((page) =>
      marketplaceComponentUsagesList({
        query: {
          page,
          page_size: MAX_PAGE_SIZE,
          resource_uuid,
          date_after,
          field: ['type', 'usage', 'billing_period'],
        },
      }),
    );
    const userUsages = await getAllPages((page) =>
      marketplaceComponentUserUsagesList({
        query: {
          page,
          page_size: MAX_PAGE_SIZE,
          resource_uuid,
          date_after,
          field: [
            'component_type',
            'usage',
            'billing_period',
            'username',
            'measured_unit',
          ],
        },
      }),
    );
    return { components, usages, userUsages, offeringType };
  } catch (error) {
    if (error?.response?.status === 404) {
      return { components, usages: [], userUsages: [], offeringType };
    }
    throw new Error(
      `Error while getting usages for resource: ${resource_uuid}, ${error.message}`,
    );
  }
};

export const useResourceUsageTabs = (onlyUserUsages = false) => {
  const tabs = [
    {
      key: 'marketplace-component-usages',
      title: translate('Total usages'),
      component: lazyComponent(() =>
        import('./ResourceComponentUsageTable').then((module) => ({
          default: module.ResourceComponentUsageTable,
        })),
      ),
    },
    {
      key: 'marketplace-component-user-usages',
      title: translate('User usages'),
      component: lazyComponent(() =>
        import('./ResourceComponentUserUsageTable').then((module) => ({
          default: module.ResourceComponentUserUsageTable,
        })),
      ),
    },
  ];
  return onlyUserUsages
    ? tabs.filter((tab) => tab.key === 'marketplace-component-user-usages')
    : tabs;
};
