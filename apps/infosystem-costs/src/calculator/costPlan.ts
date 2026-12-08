import { Quote, QuoteCandidate, QuoteComponent } from 'waldur-js-client';

/** Rows left out of an environment, by `${environment key}:${component uuid}`. */
export type Excluded = Record<string, boolean>;

/** The quote of each environment, by its key. */
export type Quotes = Record<string, Quote | undefined>;

export const excludedKey = (environment: string, component: string) =>
  `${environment}:${component}`;

/** The rows left out, as the backend takes them: component uuids by environment key. */
export const excludedByEnvironment = (excluded: Excluded, keys: string[]) =>
  Object.fromEntries(
    keys.map((key) => [
      key,
      Object.keys(excluded)
        .filter((item) => excluded[item] && item.startsWith(`${key}:`))
        .map((item) => item.slice(key.length + 1)),
    ]),
  );

export const isIncluded = (
  excluded: Excluded,
  environment: string,
  component: string,
) => !excluded[excludedKey(environment, component)];

/**
 * How a function is provided in one environment: the offering chosen for it
 * in production, priced at the environment's sizing, or why that offering
 * does not cover it.
 */
export interface PhaseCell {
  candidate?: QuoteCandidate;
  monthly: number | null;
  problem: string;
}

export const phaseCell = (
  row: QuoteComponent | undefined,
  offering: string | null | undefined,
): PhaseCell => {
  if (!row || !offering) {
    return { monthly: null, problem: '' };
  }
  const candidate = row.candidates.find(
    (item) => item.offering_uuid === offering,
  );
  if (!candidate) {
    return { monthly: null, problem: '' };
  }
  if (!candidate.fits || candidate.monthly === null) {
    return { candidate, monthly: null, problem: candidate.problem };
  }
  return { candidate, monthly: Number(candidate.monthly), problem: '' };
};

/** The offering each function is provided by: production's choice. */
export const chosenOfferings = (production?: Quote): Record<string, string> =>
  Object.fromEntries(
    (production?.components || [])
      .filter((row) => row.chosen_offering_uuid)
      .map((row) => [row.uuid, row.chosen_offering_uuid]),
  );

/** What the included functions of an environment cost a month. */
export const phaseMonthly = (
  environment: string,
  quote: Quote | undefined,
  chosen: Record<string, string>,
  excluded: Excluded,
) =>
  (quote?.components || []).reduce((sum, row) => {
    if (!isIncluded(excluded, environment, row.uuid)) return sum;
    const { monthly } = phaseCell(row, chosen[row.uuid]);
    return sum + (monthly ?? 0);
  }, 0);

export interface CsvInput {
  production?: Quote;
  quotes: Quotes;
  /** The environments in order, with the name each is shown by. */
  environments: { key: string; name: string }[];
  /** The keys of the environments whose cost runs on after go-live. */
  running: string[];
  excluded: Excluded;
  sizingText(row: QuoteComponent): string;
  labels: {
    function: string;
    sizing: string;
    offering: string;
    provider: string;
    plan: string;
    included: string;
    monthly: string;
    notAvailable: string;
    phaseTotal: string;
    productionYearly: string;
  };
}

/** The cost plan as rows for a CSV file: functions, then the totals. */
export const costPlanRows = ({
  production,
  quotes,
  environments,
  running,
  excluded,
  sizingText,
  labels,
}: CsvInput): string[][] => {
  const chosen = chosenOfferings(production);
  const header = [
    labels.function,
    labels.sizing,
    labels.offering,
    labels.provider,
    labels.plan,
    ...environments.flatMap((environment) => [
      `${environment.name}: ${labels.sizing}`,
      `${environment.name}: ${labels.included}`,
      `${environment.name}: ${labels.monthly}`,
    ]),
  ];
  const rows = (production?.components || []).map((row) => {
    const candidate = row.candidates.find(
      (item) => item.offering_uuid === chosen[row.uuid],
    );
    return [
      row.name,
      sizingText(row),
      candidate?.offering_name || '',
      candidate?.provider_name || '',
      candidate?.plan_name || '',
      ...environments.flatMap(({ key }) => {
        const own = quotes[key]?.components.find(
          (item) => item.uuid === row.uuid,
        );
        const cell = phaseCell(own, chosen[row.uuid]);
        return [
          own ? sizingText(own) : '',
          isIncluded(excluded, key, row.uuid) ? '1' : '0',
          cell.monthly === null ? labels.notAvailable : cell.monthly.toFixed(2),
        ];
      }),
    ];
  });
  const monthly = Object.fromEntries(
    environments.map(({ key }) => [
      key,
      phaseMonthly(key, quotes[key], chosen, excluded),
    ]),
  );
  const yearly = running.reduce((sum, key) => sum + (monthly[key] ?? 0), 0);
  return [
    header,
    ...rows,
    [],
    ...environments.map((environment) => [
      `${environment.name}: ${labels.phaseTotal}`,
      monthly[environment.key].toFixed(2),
    ]),
    [labels.productionYearly, (yearly * 12).toFixed(2)],
  ];
};

/** A name as it may stand in a file name: "Three-tier web application" → "three-tier-web-application". */
export const fileSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'template';
