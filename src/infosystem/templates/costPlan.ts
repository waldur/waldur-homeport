import { DateTime } from 'luxon';
import { Quote, QuoteCandidate, QuoteComponent } from 'waldur-js-client';

/** The phases of a cost plan, in the order an infosystem goes through them. */
export const PHASES = ['test', 'staging', 'production'] as const;
export type Phase = (typeof PHASES)[number];

/** The phases that end, before production runs for good. */
export const TIMED_PHASES = ['test', 'staging'] as const;
export type TimedPhase = (typeof TIMED_PHASES)[number];

export type Durations = Record<TimedPhase, number>;

/** Rows left out of a phase, by `${phase}:${component uuid}`. */
export type Excluded = Record<string, boolean>;

export const excludedKey = (phase: Phase, component: string) =>
  `${phase}:${component}`;

/** The rows left out, as the backend takes them: component uuids by phase. */
export const excludedByPhase = (excluded: Excluded) =>
  Object.fromEntries(
    PHASES.map((phase) => [
      phase,
      Object.keys(excluded)
        .filter((key) => excluded[key] && key.startsWith(`${phase}:`))
        .map((key) => key.slice(phase.length + 1)),
    ]),
  );

export const isIncluded = (
  excluded: Excluded,
  phase: Phase,
  component: string,
) => !excluded[excludedKey(phase, component)];

/**
 * How a function is provided in one phase: the offering chosen for it in
 * production, priced at the phase's sizing, or why that offering does not
 * cover the phase.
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

/** What the included functions of a phase cost a month. */
export const phaseMonthly = (
  phase: Phase,
  quote: Quote | undefined,
  chosen: Record<string, string>,
  excluded: Excluded,
) =>
  (quote?.components || []).reduce((sum, row) => {
    if (!isIncluded(excluded, phase, row.uuid)) return sum;
    const { monthly } = phaseCell(row, chosen[row.uuid]);
    return sum + (monthly ?? 0);
  }, 0);

export interface PlanSummary {
  /** What the phases before production cost in all. */
  toGoLive: number;
  /** How many months the phases before production take. */
  months: number;
  goLive: DateTime;
  productionMonthly: number;
  productionYearly: number;
}

export const summarize = (
  monthly: Record<Phase, number>,
  durations: Durations,
  start: Date,
): PlanSummary => {
  const months = TIMED_PHASES.reduce(
    (sum, phase) => sum + Math.max(0, durations[phase] || 0),
    0,
  );
  return {
    toGoLive: TIMED_PHASES.reduce(
      (sum, phase) => sum + monthly[phase] * Math.max(0, durations[phase] || 0),
      0,
    ),
    months,
    goLive: DateTime.fromJSDate(start).plus({ months }),
    productionMonthly: monthly.production,
    productionYearly: monthly.production * 12,
  };
};

export interface CsvInput {
  production?: Quote;
  quotes: Record<Phase, Quote | undefined>;
  excluded: Excluded;
  durations: Durations;
  start: Date;
  sizingText(row: QuoteComponent): string;
  phaseLabel(phase: Phase): string;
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
    months: string;
    toGoLive: string;
    goLive: string;
    productionMonthly: string;
    productionYearly: string;
  };
}

/** The cost plan as rows for a CSV file: functions, then the totals. */
export const costPlanRows = ({
  production,
  quotes,
  excluded,
  durations,
  start,
  sizingText,
  phaseLabel,
  labels,
}: CsvInput): string[][] => {
  const chosen = chosenOfferings(production);
  const header = [
    labels.function,
    labels.sizing,
    labels.offering,
    labels.provider,
    labels.plan,
    ...PHASES.flatMap((phase) => [
      `${phaseLabel(phase)}: ${labels.included}`,
      `${phaseLabel(phase)}: ${labels.monthly}`,
    ]),
  ];
  const rows = (production?.components || []).map((row) => {
    const cells = PHASES.map((phase) =>
      phaseCell(
        quotes[phase]?.components.find((item) => item.uuid === row.uuid),
        chosen[row.uuid],
      ),
    );
    const candidate = cells[PHASES.length - 1].candidate;
    return [
      row.name,
      sizingText(row),
      candidate?.offering_name || '',
      candidate?.provider_name || '',
      candidate?.plan_name || '',
      ...PHASES.flatMap((phase, index) => [
        isIncluded(excluded, phase, row.uuid) ? '1' : '0',
        cells[index].monthly === null
          ? labels.notAvailable
          : cells[index].monthly.toFixed(2),
      ]),
    ];
  });
  const monthly = Object.fromEntries(
    PHASES.map((phase) => [
      phase,
      phaseMonthly(phase, quotes[phase], chosen, excluded),
    ]),
  ) as Record<Phase, number>;
  const summary = summarize(monthly, durations, start);
  return [
    header,
    ...rows,
    [],
    ...PHASES.map((phase) => [
      `${phaseLabel(phase)}: ${labels.phaseTotal}`,
      monthly[phase].toFixed(2),
      phase === 'production'
        ? ''
        : `${durations[phase as TimedPhase]} ${labels.months}`,
    ]),
    [labels.toGoLive, summary.toGoLive.toFixed(2)],
    [labels.goLive, summary.goLive.toISODate()],
    [labels.productionMonthly, summary.productionMonthly.toFixed(2)],
    [labels.productionYearly, summary.productionYearly.toFixed(2)],
  ];
};

/** A name as it may stand in a file name: "Three-tier web application" → "three-tier-web-application". */
export const fileSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'template';
