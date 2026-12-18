import type { CapacityQuoteOffering } from 'waldur-js-client';

/**
 * A capacity forecast: environments sized in raw capacity (vCPU, RAM, disk,
 * whatever the category's components are), each growing by its own yearly
 * rate, priced year by year on one offering.
 */

export interface ForecastEnvironment {
  /** Stable while the environment is edited; names the sizings it sends. */
  id: string;
  name: string;
  /** What it needs in the first year, by category component type. */
  amounts: Record<string, number>;
  /** How much more it needs each year, in percent, for every component. */
  rate: number;
  /**
   * The yearly growth of a component that grows otherwise than the rest,
   * in percent, by component type.
   */
  growth: Record<string, number>;
}

/** A component's yearly growth: its own, else the environment's rate. */
export const growthOf = (environment: ForecastEnvironment, type: string) =>
  environment.growth[type] ?? environment.rate ?? 0;

export const MAX_YEARS = 10;

export const yearsOf = (horizon: number) =>
  Array.from({ length: horizon }, (_, index) => index + 1);

const sizingKey = (environmentId: string, year: number) =>
  `${environmentId}:${year}`;

/**
 * An amount after `year - 1` years of compound growth, rounded up to a
 * whole unit: nobody orders 4.4 vCPU. Rounded to six decimals first, so
 * 100 at 10% is 110 and not 111 from floating point.
 */
export const amountInYear = (amount: number, growth: number, year: number) => {
  if (!amount) return 0;
  const grown = amount * Math.pow(1 + (growth || 0) / 100, year - 1);
  return Math.ceil(Number(grown.toFixed(6)));
};

export const sizingInYear = (
  environment: ForecastEnvironment,
  components: string[],
  year: number,
): Record<string, number> =>
  Object.fromEntries(
    components.map((type) => [
      type,
      amountInYear(
        environment.amounts[type] || 0,
        growthOf(environment, type),
        year,
      ),
    ]),
  );

/** Every environment in every year, as the capacity quote takes them. */
export const forecastSizings = (
  environments: ForecastEnvironment[],
  components: string[],
  horizon: number,
) =>
  environments.flatMap((environment) =>
    yearsOf(horizon).map((year) => ({
      key: sizingKey(environment.id, year),
      sizing: sizingInYear(environment, components, year),
    })),
  );

export const hasCapacity = (environments: ForecastEnvironment[]) =>
  environments.some((environment) =>
    Object.values(environment.amounts).some((amount) => amount > 0),
  );

export interface ForecastCosts {
  /** Cost per year of each environment; null where no plan covers it. */
  byEnvironment: Record<string, (number | null)[]>;
  /** Why no plan covers an environment in a year, where none does. */
  problems: Record<string, string[]>;
  /** All environments together, per year; what is not covered is left out. */
  yearly: number[];
  /** Running total up to and including each year. */
  cumulative: number[];
  total: number;
  /** Whether every environment in every year is priced. */
  complete: boolean;
}

/** What the forecast costs on one offering, year by year. */
export const forecastCosts = (
  offering: CapacityQuoteOffering | undefined,
  environments: ForecastEnvironment[],
  horizon: number,
): ForecastCosts => {
  const rows = new Map(offering?.rows.map((row) => [row.key, row]) || []);
  const years = yearsOf(horizon);
  let complete = Boolean(offering);
  const problems: Record<string, string[]> = {};
  const byEnvironment = Object.fromEntries(
    environments.map((environment) => {
      problems[environment.id] = years.map(() => '');
      return [
        environment.id,
        years.map((year, index) => {
          const row = rows.get(sizingKey(environment.id, year));
          if (!row || !row.fits || row.monthly === null) {
            complete = false;
            problems[environment.id][index] = row?.problem || '';
            return null;
          }
          return Number(row.monthly) * 12;
        }),
      ];
    }),
  );
  const yearly = years.map((_, index) =>
    environments.reduce(
      (sum, environment) => sum + (byEnvironment[environment.id][index] || 0),
      0,
    ),
  );
  const cumulative = yearly.reduce<number[]>(
    (acc, value) => [...acc, (acc[acc.length - 1] || 0) + value],
    [],
  );
  return {
    byEnvironment,
    problems,
    yearly,
    cumulative,
    total: cumulative[cumulative.length - 1] || 0,
    complete,
  };
};

/** The monthly cost of the first year, to compare offerings by. */
export const firstYearMonthly = (offering: CapacityQuoteOffering) =>
  offering.rows
    .filter((row) => row.key.endsWith(':1'))
    .reduce((sum, row) => sum + Number(row.monthly || 0), 0);

/** Why an offering cannot price the forecast: its first problem. */
export const offeringProblem = (offering: CapacityQuoteOffering) =>
  offering.rows.find((row) => !row.fits)?.problem || '';

let counter = 0;

export const newEnvironment = (
  name: string,
  amounts: Record<string, number> = {},
): ForecastEnvironment => {
  counter += 1;
  return { id: `env${counter}`, name, amounts, rate: 0, growth: {} };
};

/**
 * The forecast's starting point: each environment of the infosystem with
 * what it runs on today, rounded up to whole units as the forecast orders
 * them.
 */
export const environmentsFromCapacity = (
  rows: { name: string; amounts: Record<string, number> }[],
): ForecastEnvironment[] =>
  rows.map((row) =>
    newEnvironment(
      row.name,
      Object.fromEntries(
        Object.entries(row.amounts).map(([type, amount]) => [
          type,
          Math.ceil(Number(amount.toFixed(6))),
        ]),
      ),
    ),
  );
