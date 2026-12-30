import { OfferingComponent } from 'waldur-js-client';

/** One component of the offering, with what the proposal requests of it. */
export interface RecommendableComponent {
  component: OfferingComponent;
  requested: number;
}

/** What the proposal requests of one offering, its requests added up. */
export interface OfferingRequestedTotals {
  /** How many of the proposal's requests are on the offering. */
  requests: number;
  /** Per component type, the sum over those requests. */
  amounts: Record<string, number>;
}

/** A requested resource as either frontend holds it. */
export interface RequestRow {
  limits?: unknown;
  requested_offering?: {
    uuid?: string;
    components?: OfferingComponent[] | null;
  } | null;
}

const limitsOf = (row: RequestRow) =>
  (row.limits ?? {}) as Record<string, number | undefined>;

/** The proposal's requests of one offering. */
const requestsOf = <T extends RequestRow>(
  rows: T[],
  requestedOfferingUuid: string | null | undefined,
): T[] =>
  rows.filter((row) => row.requested_offering?.uuid === requestedOfferingUuid);

/** A component's amount over the given requests, added up. */
const sumRequested = (rows: RequestRow[], type: string): number =>
  rows.reduce((sum, row) => sum + Number(limitsOf(row)[type] ?? 0), 0);

/**
 * What the proposal requests of an offering, summed over all its requests of
 * it. An offering's recommendation is made against this total, not against
 * any one of the requests.
 */
export const offeringRequestedTotals = (
  rows: RequestRow[] | null | undefined,
  requestedOfferingUuid: string | null | undefined,
): OfferingRequestedTotals => {
  const own = requestsOf(rows ?? [], requestedOfferingUuid);
  const types = new Set(own.flatMap((row) => Object.keys(limitsOf(row))));
  return {
    requests: own.length,
    amounts: Object.fromEntries(
      [...types].map((type) => [type, sumRequested(own, type)]),
    ),
  };
};

/**
 * The components an offering's team may recommend an amount of: those billed
 * by limit that the proposal requests, its requests of the offering added up.
 * `accepted`, the contribution's `recommendable_components`, narrows them to
 * those the backend takes: the call's plan may leave a component out.
 */
export const getRecommendableComponents = (
  rows: RequestRow[],
  requestedOfferingUuid: string | null,
  accepted?: string[] | null,
): RecommendableComponent[] => {
  const own = requestsOf(rows, requestedOfferingUuid);
  const { amounts } = offeringRequestedTotals(own, requestedOfferingUuid);
  // A component may be listed on only one of the offering's requests.
  const components = new Map(
    own
      .flatMap((row) => row.requested_offering?.components ?? [])
      .map((component) => [component.type, component]),
  );
  return [...components.values()]
    .filter(
      (component) =>
        component.billing_type === 'limit' &&
        component.type in amounts &&
        (!accepted || accepted.includes(component.type)),
    )
    .map((component) => ({ component, requested: amounts[component.type] }));
};

/** The amounts as entered, numbers only; a component left empty is left out. */
export const cleanRecommendedLimits = (
  values: Record<string, number | string | null> | undefined,
): Record<string, number> =>
  Object.fromEntries(
    Object.entries(values ?? {})
      .filter(([, amount]) => amount !== null && amount !== '')
      .map(([type, amount]) => [type, Number(amount)]),
  );
