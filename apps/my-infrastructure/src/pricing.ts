/**
 * What a new VM costs and takes. A VM on a compute quota (an OpenStack
 * tenant) is not billed on its own: the quota is, by its limits. So the
 * honest answer before creating one is what share of the quota it uses, and
 * a price only where the VM offering has a priced plan of its own.
 */

interface QuotaLike {
  current_usages?: Record<string, number> | null;
  limits?: Record<string, number> | null;
}

interface SizeLike {
  cores: number;
  ram: number;
}

interface Dimension {
  used: number;
  after: number;
  limit?: number;
}

/** What `size` adds to the quota, and whether it still fits. */
export const quotaImpact = (quota: QuotaLike | undefined, size: SizeLike) => {
  const usages = (quota?.current_usages ?? {}) as Record<string, number>;
  const limits = (quota?.limits ?? {}) as Record<string, number>;
  const dimension = (key: 'cores' | 'ram', add: number): Dimension => {
    const used = usages[key] ?? 0;
    const limit = limits[key];
    return {
      used,
      after: used + add,
      limit: limit == null || limit < 0 ? undefined : limit,
    };
  };
  const cores = dimension('cores', size.cores);
  const ram = dimension('ram', size.ram);
  const over = (item: Dimension) =>
    item.limit !== undefined && item.after > item.limit;
  return {
    cores,
    ram,
    fits: !over(cores) && !over(ram),
    /** The dimension that does not fit, for the message. */
    short: over(cores) ? 'cores' : over(ram) ? 'ram' : undefined,
  };
};

interface PlanLike {
  url?: string;
  unit_price?: string | number | null;
  unit?: string | null;
}

/** The price of the offering's own plan, if it has one with a price. */
export const ownPlanPrice = (offering: {
  uuid: string;
  plans?: PlanLike[] | null;
}) => {
  const plan = offering.plans?.find((item) =>
    item.url?.includes(`/${offering.uuid}/`),
  );
  const amount = Number(plan?.unit_price);
  return plan && amount > 0
    ? { amount, unit: plan.unit ?? undefined }
    : undefined;
};

/**
 * This month's cost as one figure for every page: the invoice so far, which
 * Usage & billing itemises. The project estimate stands in only when no
 * invoice lines are visible (none yet, or not shared with the viewer), and
 * the month's estimate is shown only when it is not below what is already
 * billed, where it would contradict it.
 */
export const monthCost = (
  invoiceTotal: number | undefined,
  hasInvoiceLines: boolean,
  estimate?: { current?: string | number; total?: string | number } | null,
) => {
  const current = Number(estimate?.current);
  const total = Number(estimate?.total);
  const soFar = hasInvoiceLines
    ? (invoiceTotal ?? 0)
    : Number.isNaN(current)
      ? undefined
      : current;
  return {
    soFar,
    fromEstimate: !hasInvoiceLines && soFar !== undefined,
    expected:
      !Number.isNaN(total) && soFar !== undefined && total > soFar
        ? total
        : undefined,
  };
};
