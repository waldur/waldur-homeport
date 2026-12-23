import { formatLocaleDecimal, formatLocalePercent } from 'waldur-i18n-runtime';
import { translate } from 'waldur-i18n-runtime';
import {
  Analysis,
  AvailabilityStatusEnum,
  AvailabilityExclusionReasonEnum,
  AvailabilityMethodEnum,
  SinglePointOfFailureReasonEnum,
} from 'waldur-js-client';

/**
 * The availability of an infosystem as the analysis gives it, calculated
 * from the offerings' promises along the service path. Not in the SDK yet.
 */
type AvailabilityStatus = AvailabilityStatusEnum;

export type ExclusionReason = AvailabilityExclusionReasonEnum;

interface AvailabilityResource {
  name: string;
  offering: string | null;
  /** The promise of the resource's offering, 0..1; null when it has none. */
  value: number | null;
}

export interface AvailabilitySite {
  site: string;
  /** The site's own availability: the promise of the offering defining it. */
  site_value: number | null;
  resources: AvailabilityResource[];
  /** The copies in the site together, before the site's own failures. */
  pool_value: number | null;
  /** `site_value × pool_value`. */
  value: number | null;
}

export interface AvailabilityComponent {
  name: string;
  role?: string;
  on_path?: boolean;
  /** With its sites: what it gives on its own. */
  value: number | null;
  /**
   * Its availability given its sites are up: the pool of its copies. Left
   * out by a backend that multiplied each component's site in on its own.
   */
  pool_value?: number | null;
  required_count: number;
  sites: AvailabilitySite[];
  exclusion_reason?: ExclusionReason | null;
}

export interface MissingPromise {
  offering: string;
  components: string[];
  /** Where the promise is set, when the backend gives it. */
  offering_uuid?: string;
  customer_uuid?: string;
}

export interface AvailabilityAnalysis {
  status: AvailabilityStatus;
  value: number | null;
  at_most: number | null;
  target: number | null;
  meets_target: boolean | null;
  downtime: { year_minutes: number; month_minutes: number } | null;
  entry_points: string[];
  entry_points_derived: boolean;
  limiting_component: string | null;
  components: AvailabilityComponent[];
  path: string[];
  excluded: { name: string; reason: ExclusionReason }[];
  operator_access: { value: number | null; components: string[] } | null;
  missing_promises: MissingPromise[];
  /**
   * The distinct sites on the path with their own availability: each counts
   * once for the service, as components in one site fail together.
   */
  sites?: { site: string; value: number | null }[];
  /** "approximate" when too many sites to weigh every combination. */
  method?: AvailabilityMethodEnum;
  limiting_site?: string | null;
}

/** The availability as the analysis gave it before it was calculated. */
interface LegacyAvailability {
  status: string;
  reason?: string;
  missing_promises: string[];
}

export type SinglePointReason = SinglePointOfFailureReasonEnum;

export interface SinglePoint {
  name: string;
  /** Null for the older analysis, which gives names only. */
  reason: SinglePointReason | null;
}

/** The analysis, as either the older or the calculating backend gives it. */
export type AnalysisData = Omit<
  Analysis,
  'availability' | 'single_points_of_failure'
> & {
  availability: AvailabilityAnalysis | LegacyAvailability;
  single_points_of_failure: Array<string | SinglePoint>;
  /** The one site holding every path component, if there is one. */
  single_site?: string | null;
};

/**
 * The calculated availability, or null for the older analysis, which only
 * says "unknown" and names the offerings without a promise.
 */
export const getAvailability = (
  data: Pick<AnalysisData, 'availability'>,
): AvailabilityAnalysis | null => {
  const availability = data.availability as AvailabilityAnalysis;
  return availability &&
    Array.isArray(availability.components) &&
    Array.isArray(availability.path)
    ? availability
    : null;
};

/** The offerings without a promise, by name, in either shape. */
export const getMissingPromiseNames = (
  data: Pick<AnalysisData, 'availability'>,
): string[] =>
  (
    (data.availability?.missing_promises || []) as Array<
      string | MissingPromise
    >
  ).map((item) => (typeof item === 'string' ? item : item.offering));

/** The single points of failure, in either shape. */
export const getSinglePoints = (
  data: Pick<AnalysisData, 'single_points_of_failure'>,
): SinglePoint[] =>
  (data.single_points_of_failure || []).map((item) =>
    typeof item === 'string' ? { name: item, reason: null } : item,
  );

export const getSinglePointReasonLabel = (reason: SinglePointReason) =>
  reason === 'single-site'
    ? translate('single site')
    : translate('single copy');

export const getExclusionReasonLabel = (reason: ExclusionReason) =>
  ({
    'soft-dependency': translate('Reached only over a soft dependency'),
    'not-critical': translate('Not critical: the service works without it'),
    'off-path': translate('Not on the service path'),
    'operator-access': translate('Operator access, counted on its own'),
    hidden: translate('Hidden from you'),
  })[reason] || reason;

/**
 * A fraction as a percentage in the UI's locale ("99.85%", "99,85 %"): two
 * decimals, more only when two would round a value short of 1 up to 100%.
 */
export const formatPercent = (value: number) => {
  let digits = 2;
  while (
    digits < 5 &&
    value < 1 &&
    Number((value * 100).toFixed(digits)) >= 100
  )
    digits++;
  return formatLocalePercent(value, { minimumFractionDigits: digits });
};

/** An input of a formula, as it was promised: 0.999, 0.9995. */
export const formatFactor = (value: number | null) =>
  value === null || value === undefined
    ? '?'
    : formatLocaleDecimal(value, { maximumFractionDigits: 6 });

/**
 * A result of a formula, to five decimals: 0.99950; more only when five
 * would round a value short of 1 up to 1.
 */
export const formatResult = (value: number | null) => {
  if (value === null || value === undefined) return '?';
  let digits = 5;
  while (digits < 9 && value < 1 && Number(value.toFixed(digits)) >= 1)
    digits++;
  return formatLocaleDecimal(value, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

const MINUTES_PER_YEAR = 365 * 24 * 60;
const MINUTES_PER_MONTH = MINUTES_PER_YEAR / 12;

/** Minutes as "21 h 54 m", "45 m" or "3 d 15 h". */
export const formatDowntime = (minutes: number) => {
  const total = Math.round(minutes);
  const days = Math.floor(total / (24 * 60));
  const hours = Math.floor((total % (24 * 60)) / 60);
  const rest = total % 60;
  if (days > 0) return translate('{days} d {hours} h', { days, hours });
  if (hours > 0) {
    return translate('{hours} h {minutes} m', { hours, minutes: rest });
  }
  return translate('{minutes} m', { minutes: rest });
};

/** The value the figures are about: the known one, or the upper bound. */
export const getHeadlineValue = (availability: AvailabilityAnalysis) =>
  availability.status === 'known'
    ? availability.value
    : availability.status === 'partial'
      ? availability.at_most
      : null;

/** Downtime a year and a month, from the backend or from the value. */
export const getDowntime = (availability: AvailabilityAnalysis) => {
  if (availability.downtime) return availability.downtime;
  const value = getHeadlineValue(availability);
  if (value === null || value === undefined) return null;
  return {
    year_minutes: (1 - value) * MINUTES_PER_YEAR,
    month_minutes: (1 - value) * MINUTES_PER_MONTH,
  };
};

export const DOWNTIME_PERIODS = {
  year: MINUTES_PER_YEAR,
  month: MINUTES_PER_MONTH,
};

/** `(1 − 0.999)²` for equal factors, `(1 − 0.999)(1 − 0.998)` otherwise. */
const formatFailureProduct = (
  values: Array<number | null>,
  format: (value: number | null) => string = formatFactor,
) => {
  const factors = values.map((value) => `(1 − ${format(value)})`);
  const equal = values.every((value) => value === values[0]);
  if (equal && values.length > 1) {
    return `${factors[0]}${toSuperscript(values.length)}`;
  }
  return factors.join('');
};

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const toSuperscript = (count: number) =>
  String(count)
    .split('')
    .map((digit) => SUPERSCRIPT[Number(digit)])
    .join('');

const copiesOf = (component: AvailabilityComponent) =>
  component.sites.reduce((sum, site) => sum + site.resources.length, 0);

/** The pool of a site's copies: `0.999` for one, `(1 − (1 − 0.999)²)` for more. */
const formatPool = (site: AvailabilitySite, requiredCount: number) => {
  const values = site.resources.map((resource) => resource.value);
  if (requiredCount > 1) {
    return translate('P(≥ {required} of {count} up)', {
      required: requiredCount,
      count: values.length,
    });
  }
  if (values.length === 1) return formatFactor(values[0]);
  return `(1 − ${formatFailureProduct(values)})`;
};

/** One site's term: `0.9995 × (1 − (1 − 0.999)²)`. */
const formatSiteTerm = (site: AvailabilitySite, requiredCount: number) =>
  `${formatFactor(site.site_value)} × ${formatPool(site, requiredCount)}`;

/** Whether the site of each component counts once for the service. */
export const countsSitesOnce = (availability: AvailabilityAnalysis) =>
  Array.isArray(availability.sites);

const hasPool = (component: AvailabilityComponent) =>
  component.pool_value !== undefined;

/**
 * The pool of one component, given its sites are up: `P(is-web) = 1 − (1 −
 * 0.999)² = 0.999999`, `P(is-db) = 0.999`, or k of n for a quorum.
 */
const getPoolLine = (component: AvailabilityComponent) => {
  const label = `P(${component.name})`;
  const required = component.required_count || 1;
  const result = formatResult(component.pool_value);
  if (component.exclusion_reason === 'hidden') {
    return `${label} = ${translate('unknown (hidden)')}`;
  }
  const resources = component.sites.flatMap((site) => site.resources);
  if (!resources.length) return `${label} = ${result}`;
  if (required > 1) {
    return `${label} = ${translate('P(≥ {required} of {count} up)', {
      required,
      count: resources.length,
    })} = ${result}`;
  }
  if (component.sites.length > 1) {
    return `${label} = 1 − ${formatFailureProduct(
      component.sites.map((site) => site.pool_value),
      formatResult,
    )} = ${result}`;
  }
  if (resources.length === 1) {
    return `${label} = ${formatFactor(component.pool_value ?? resources[0].value)}`;
  }
  return `${label} = 1 − ${formatFailureProduct(
    resources.map((resource) => resource.value),
  )} = ${result}`;
};

/**
 * A component with its site, as the calculation table shows it on its own:
 * `A(is-web) = s(lab-cloud) × P(is-web) = 0.9995 × 0.999999 = 0.99950`.
 */
const getWithSiteLine = (component: AvailabilityComponent) => {
  const result = formatResult(component.value);
  if (component.sites.length !== 1) {
    return `A(${component.name}) = ${result}`;
  }
  const [site] = component.sites;
  return `A(${component.name}) = s(${site.site}) × P(${component.name}) = ${formatFactor(
    site.site_value,
  )} × ${formatFactor(component.pool_value)} = ${result}`;
};

/** The pool line, then the component with its site. */
export const getComponentDetailLines = (component: AvailabilityComponent) =>
  hasPool(component) && component.exclusion_reason !== 'hidden'
    ? [getPoolLine(component), getWithSiteLine(component)]
    : getComponentLines(component);

/**
 * The worked lines of one component: a line per site when it spans several,
 * then its own, e.g. `is-web = 0.9995 × (1 − (1 − 0.999)²) = 0.99950`.
 */
export const getComponentLines = (component: AvailabilityComponent) => {
  if (hasPool(component)) return [getPoolLine(component)];
  const required = component.required_count || 1;
  const result = formatResult(component.value);
  if (component.exclusion_reason === 'hidden') {
    return [`${component.name} = ${translate('unknown (hidden)')}`];
  }
  if (!component.sites.length) {
    return [`${component.name} = ${result}`];
  }
  if (component.sites.length === 1) {
    const [site] = component.sites;
    const pool =
      required > 1 && site.pool_value !== null
        ? ` = ${formatFactor(site.site_value)} × ${formatResult(site.pool_value)}`
        : '';
    return [
      `${component.name} = ${formatSiteTerm(site, required)}${pool} = ${result}`,
    ];
  }
  if (required > 1) {
    // The quorum is counted over every copy at once, then each site whose
    // loss alone breaks it multiplies in.
    return [
      `${component.name} = ${translate(
        'P(≥ {required} of {count} up across sites)',
        { required, count: copiesOf(component) },
      )} = ${result}`,
    ];
  }
  const siteLines = component.sites.map(
    (site) =>
      `${component.name} @ ${site.site} = ${formatSiteTerm(site, required)} = ${formatResult(site.value)}`,
  );
  return [
    ...siteLines,
    `${component.name} = 1 − ${formatFailureProduct(
      component.sites.map((site) => site.value),
      formatResult,
    )} = ${result}`,
  ];
};

const formatPathFactor = (
  value: number | null | undefined,
  availability: AvailabilityAnalysis,
) =>
  value === null || value === undefined
    ? availability.status === 'partial'
      ? '1'
      : '?'
    : formatFactor(value);

/**
 * The service with each site counted once. One site:
 * `A = s(lab-cloud) × P(is-web) × P(is-app) × P(is-db) = …`. Several: every
 * combination of sites up and down, weighted by its probability.
 */
const getSitePathLines = (availability: AvailabilityAnalysis) => {
  const byName = new Map(
    availability.components.map((component) => [component.name, component]),
  );
  const value = getHeadlineValue(availability);
  const relation = availability.status === 'partial' ? '≤' : '=';
  const sites = availability.sites;
  if (sites.length > 1) {
    return [
      ...sites.map(
        (site) =>
          `s(${site.site}) = ${formatPathFactor(site.value, availability)}`,
      ),
      `A = Σ ${translate('over sites up/down')}: Π(s or 1 − s) × Π P(c | ${translate('its sites up')})`,
      `  ${availability.method === 'approximate' ? '≈' : relation} ${formatResult(value)}`,
    ];
  }
  const symbolic = [
    ...sites.map((site) => `s(${site.site})`),
    ...availability.path.map((name) => `P(${name})`),
  ].join(' × ');
  const numbers = [
    ...sites.map((site) => formatPathFactor(site.value, availability)),
    ...availability.path.map((name) =>
      formatPathFactor(byName.get(name)?.pool_value, availability),
    ),
  ].join(' × ');
  return [
    `A = ${symbolic}`,
    `  ${relation} ${numbers} ${relation} ${formatResult(value)}`,
  ];
};

/**
 * The service path worked out. A backend counting each site once gives the
 * site factors; an older one multiplies the components' own figures:
 * `A = A(is-web) × A(is-app) × A(is-db) = 0.99750`.
 */
export const getPathLines = (availability: AvailabilityAnalysis) => {
  if (!availability.path.length) return [];
  if (countsSitesOnce(availability)) return getSitePathLines(availability);
  const byName = new Map(
    availability.components.map((component) => [component.name, component]),
  );
  const value = getHeadlineValue(availability);
  const relation = availability.status === 'partial' ? '≤' : '=';
  const symbolic = availability.path.map((name) => `A(${name})`).join(' × ');
  const numbers = availability.path
    .map((name) => {
      const component = byName.get(name);
      return component?.value === null || component?.value === undefined
        ? availability.status === 'partial'
          ? '1'
          : '?'
        : formatResult(component.value);
    })
    .join(' × ');
  return [
    `A = ${symbolic}`,
    `  ${relation} ${numbers} ${relation} ${formatResult(value)}`,
  ];
};
