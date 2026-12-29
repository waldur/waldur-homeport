import { OfferingComponent } from 'waldur-js-client';

export type Limits = Record<string, number>;

export type LimitParser = (limits: Limits) => Limits;

/** What an offering lets a customer ask for, per component type. */
export type OfferingLimits = Record<string, { min: number; max: number }>;

export interface Component extends OfferingComponent {
  price: number;
  amount: number;
  prices: number[];
  subTotal: number;
  displayAmount?: number;
  durationInMonths?: number;
  /**
   * A prepaid component of an offering that shows prepaid limits as one total
   * (`display_prepaid_limits_as_total`): `amount` — the monthly figure times
   * `durationInMonths` — is the quantity to state, not `displayAmount`.
   */
  showTotalAmount?: boolean;
  /**
   * True when the component's quantity is chosen by the customer at order time
   * and no order supplies it yet (public offering pricing). `amount` is 0 by
   * fallback in that case and must not be presented as an included quantity.
   */
  quantityUnknown?: boolean;
  /**
   * What one billing of a limit component costs: `subTotal` over its limit
   * period (a quarterly limit is billed once a quarter, for the whole quarter).
   * Per plan unit when the plan has no monthly period to derive it from.
   */
  limitPeriodPrice?: number;
  discountApplied?: boolean;
  discountAmount?: number;
  discountPercent?: number;
  discountDeferred?: boolean;
}

export interface PricesData {
  components: Component[];
  periods: string[];
  total: number;
  totalPeriods: number[];
  periodKeys: string[];
  /**
   * How many plan units (hour, day, …) each of `periods` spans: a component's
   * `subTotal` is per plan unit, and its `prices[i]` is `subTotal × multipliers[i]`.
   */
  multipliers: number[];
  /** The plan's billing unit (hour, day, month, quarter, …); '' without a plan. */
  unit: string;
}

/** The period a plan's recurring prices are stated in: 'quarterly' only on a
 * plan priced per quarter, which has no monthly period. */
export type PlanPeriod = 'monthly' | 'quarterly' | 'annual';
