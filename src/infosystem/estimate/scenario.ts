import type {
  BasePublicPlan,
  EstimateChangeRequest,
  EstimateResource,
  EstimateResourcePrice,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { defaultCurrency, formatCurrency } from '@/core/formatCurrency';
import { formatUsageValue } from '@/core/formatNumber';
import { translate } from '@/i18n';
import {
  getFormLimitParser,
  getFormLimitSerializer,
} from '@/marketplace/common/registry';

/** What the user changed on one bound resource. */
export interface ResourceEdit {
  /** The new limits as typed, in the units shown, by component type. */
  limits?: Record<string, string | number>;
  /** Another plan of the resource's offering. */
  plan?: string;
  removed?: boolean;
  /** The key of the suggestion the edit came from. */
  suggestion?: string;
}

/** A resource the scenario adds. */
export interface Addition {
  key: string;
  /** The infosystem component it is shown under. */
  componentUuid?: string;
  /** Ordered from a planned component: its plan comes from the component. */
  planned?: boolean;
  plan?: string;
  project?: string;
  name?: string;
  /** In the API's units, as the resource it copies has them. */
  limits?: Record<string, number>;
  /** The key of the suggestion the addition came from. */
  suggestion?: string;
}

export interface Scenario {
  edits: Record<string, ResourceEdit>;
  additions: Addition[];
}

export const EMPTY_SCENARIO: Scenario = { edits: {}, additions: [] };

/** The row a change of the request came from: a resource or an addition. */
export type ChangeOwner = string;

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const numbersOnly = (limits: Record<string, unknown> | undefined) =>
  Object.fromEntries(
    Object.entries(limits || {}).filter(
      ([, value]) => typeof value === 'number' && Number.isFinite(value),
    ),
  ) as Record<string, number>;

/**
 * Limits in the units the order form shows them in: an OpenStack tenant
 * stores RAM and storage in MB and shows them in GB.
 */
const toDisplayLimits = (
  offeringType: string,
  limits: Record<string, number> | undefined,
): Record<string, number> =>
  numbersOnly(getFormLimitParser(offeringType)({ ...(limits || {}) }));

const toApiLimits = (
  offeringType: string,
  limits: Record<string, number>,
): Record<string, number> => {
  const serialized = numbersOnly(
    getFormLimitSerializer(offeringType)({ ...limits }),
  );
  return Object.fromEntries(
    Object.keys(limits)
      .filter((key) => key in serialized)
      .map((key) => [key, Math.round(serialized[key])]),
  );
};

/** The limits of an edit that differ from the resource's, in display units. */
const getChangedLimits = (
  resource: Pick<EstimateResource, 'offering_type' | 'limits'>,
  edit: ResourceEdit | undefined,
): Record<string, number> => {
  const current = toDisplayLimits(resource.offering_type, resource.limits);
  const changed: Record<string, number> = {};
  Object.entries(edit?.limits || {}).forEach(([key, value]) => {
    const number = toNumber(value);
    if (number !== null && number !== current[key]) changed[key] = number;
  });
  return changed;
};

/** Whether the edit changes anything about the resource. */
export const isEdited = (
  resource: Pick<EstimateResource, 'offering_type' | 'limits' | 'plan_uuid'>,
  edit: ResourceEdit | undefined,
) =>
  Boolean(
    edit &&
    (edit.removed ||
      (edit.plan && edit.plan !== resource.plan_uuid) ||
      Object.keys(getChangedLimits(resource, edit)).length),
  );

/**
 * The scenario as the estimate endpoint takes it, and for each change the
 * row it came from, to put a refusal next to that row.
 */
export const buildChanges = (
  scenario: Scenario,
  resources: EstimateResource[],
  defaultProject?: string,
): { changes: EstimateChangeRequest[]; owners: ChangeOwner[] } => {
  const changes: EstimateChangeRequest[] = [];
  const owners: ChangeOwner[] = [];
  const seen = new Set<string>();
  resources.forEach((resource) => {
    const uuid = resource.uuid;
    if (!uuid || seen.has(uuid)) return;
    seen.add(uuid);
    const edit = scenario.edits[uuid];
    if (!edit) return;
    if (edit.removed) {
      changes.push({ action: 'remove', resource: uuid });
      owners.push(uuid);
      return;
    }
    const limits = getChangedLimits(resource, edit);
    if (Object.keys(limits).length) {
      changes.push({
        action: 'resize',
        resource: uuid,
        limits: toApiLimits(resource.offering_type, limits),
      });
      owners.push(uuid);
    }
    if (edit.plan && edit.plan !== resource.plan_uuid) {
      changes.push({ action: 'switch', resource: uuid, plan: edit.plan });
      owners.push(uuid);
    }
  });
  scenario.additions.forEach((addition) => {
    const change: EstimateChangeRequest = { action: 'add' };
    if (addition.planned) change.component = addition.componentUuid;
    else change.plan = addition.plan;
    const project = addition.project || defaultProject;
    if (project) change.project = project;
    if (addition.name) change.name = addition.name;
    if (addition.limits && Object.keys(addition.limits).length) {
      change.limits = addition.limits;
    }
    changes.push(change);
    owners.push(addition.key);
  });
  return { changes, owners };
};

/** How many resources the scenario changes, adds or removes. */
export const countChanges = (
  scenario: Scenario,
  resources: EstimateResource[],
) =>
  resources.filter(
    (resource, index) =>
      resource.uuid &&
      resources.findIndex((item) => item.uuid === resource.uuid) === index &&
      isEdited(resource, scenario.edits[resource.uuid]),
  ).length + scenario.additions.length;

/** Statuses of a resource that bring a plan, and with it its usage prices. */
const BRINGS_PLAN = ['added', 'switched'];

/**
 * The resources the scenario adds, or moves to another plan, that are also
 * billed by usage: their monthly figures leave that part out.
 */
export const getUsageAdded = (resources: EstimateResource[]) =>
  resources.filter(
    (resource) =>
      BRINGS_PLAN.includes(resource.status) &&
      resource.usage_components.length > 0,
  );

/** "€0.05 per GB per month, €0.01 per request", for a tooltip. */
export const describeUsagePrices = (resources: EstimateResource[]) =>
  resources
    .flatMap((resource) =>
      resource.usage_components.map((usage) =>
        translate('{component}: {price}', {
          component: usage.name,
          price: describeUnitPrice(
            usage,
            resource.changed_plan_unit || resource.plan_unit,
          ),
        }),
      ),
    )
    .join('; ');

/** The first day of each of the next ``count`` months, as YYYY-MM-DD. */
export const getMonthOptions = (now = new Date(), count = 12) =>
  Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() + 1 + index, 1);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${date.getFullYear()}-${month}-01`;
  });

/** A unit price, with the decimals a small one needs: €0.0057, not €0.006. */
const unitCurrency = (value: string | number) =>
  formatCurrency(value, ENV.plugins.WALDUR_CORE.CURRENCY_NAME, 4);

const getPeriodNames = (): Record<string, string> => ({
  month: translate('month'),
  quarter: translate('quarter'),
  half_month: translate('half month'),
  day: translate('day'),
  hour: translate('hour'),
});

/** "cores" → "core", for a price per one of them; "GB" stays. */
const singular = (unit: string) =>
  /^[a-z]{4,}s$/.test(unit) ? unit.slice(0, -1) : unit;

/**
 * A unit price in words: "€0.10 per core per day", or "€1,770.00 per
 * month" for a fixed component.
 */
export const describeUnitPrice = (
  price: Pick<EstimateResourcePrice, 'unit_price' | 'measured_unit'> & {
    billing_type?: string;
  },
  planUnit: string,
) => {
  const amount = unitCurrency(price.unit_price);
  const period = getPeriodNames()[planUnit];
  const unit =
    price.billing_type === 'fixed' ? '' : singular(price.measured_unit || '');
  if (unit && period) {
    return translate('{price} per {unit} per {period}', {
      price: amount,
      unit,
      period,
    });
  }
  if (unit) return translate('{price} per {unit}', { price: amount, unit });
  if (period) {
    return translate('{price} per {period}', { price: amount, period });
  }
  return amount;
};

const formatAmount = (value: number) => formatUsageValue(value, false, 2);

/** One limit as a short phrase: "16 cores", "64 GB RAM". */
export const formatLimit = (
  value: number,
  price: Pick<EstimateResourcePrice, 'name' | 'measured_unit'> | undefined,
  type: string,
) => {
  const amount = formatAmount(value);
  if (!price) return `${amount} ${type}`;
  const unit = price.measured_unit || '';
  if (!unit || unit.toLowerCase() === price.name.toLowerCase()) {
    return `${amount} ${price.name.toLowerCase()}`;
  }
  // "Secure CPU Cores" counted in cores: "8 Secure CPU Cores".
  if (price.name.toLowerCase().endsWith(unit.toLowerCase())) {
    return `${amount} ${price.name}`;
  }
  return `${amount} ${unit} ${price.name}`;
};

export interface LimitLine {
  type: string;
  price?: EstimateResourcePrice;
  current?: number;
  changed?: number;
}

/**
 * The resource's limits in display units, the plan's limit components
 * first; ``changed`` is what the scenario sets.
 */
export const getLimitLines = (
  resource: EstimateResource,
  edit?: ResourceEdit,
): LimitLine[] => {
  const current = toDisplayLimits(resource.offering_type, resource.limits);
  const fromBackend = toDisplayLimits(
    resource.offering_type,
    resource.changed_limits,
  );
  const typed = getChangedLimits(resource, edit);
  const prices = resource.prices.filter(
    (price) => price.billing_type === 'limit',
  );
  const types = [
    ...prices.map((price) => price.type),
    ...Object.keys(current).filter(
      (type) => !prices.some((price) => price.type === type),
    ),
  ];
  return types
    .map((type) => ({
      type,
      price: prices.find((price) => price.type === type),
      current: current[type],
      changed: typed[type] ?? fromBackend[type] ?? current[type],
    }))
    .filter(
      (line) =>
        line.current !== undefined ||
        (line.changed !== undefined && line.changed !== 0),
    );
};

/** A plan option's price in words, for a plan picker. */
export const describePlanPrice = (plan: BasePublicPlan) => {
  const period = getPeriodNames()[plan.unit];
  let fixed = 0;
  const perUnit: string[] = [];
  let usage = false;
  plan.components.forEach((component) => {
    const price = Number(plan.prices?.[component.type] ?? component.price);
    if (!price) return;
    if (component.billing_type === 'fixed') {
      fixed += price * (component.amount || 1);
    } else if (component.billing_type === 'limit') {
      perUnit.push(
        translate('{price} per {unit}', {
          price: unitCurrency(price),
          unit: singular(component.measured_unit || component.name),
        }),
      );
    } else if (component.billing_type === 'usage') {
      usage = true;
    }
  });
  const parts: string[] = [];
  if (fixed) {
    parts.push(
      period
        ? translate('{price} per {period}', {
            price: defaultCurrency(fixed),
            period,
          })
        : defaultCurrency(fixed),
    );
  }
  if (perUnit.length) {
    const limits = perUnit.slice(0, 3).join(', ');
    parts.push(
      period
        ? translate('{prices} a {period}', { prices: limits, period })
        : limits,
    );
  }
  if (usage) parts.push(translate('plus usage'));
  return parts.length ? parts.join('; ') : translate('no price');
};
