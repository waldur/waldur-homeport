import { translate } from 'waldur-i18n-runtime';
import { CallOfferingComponentBounds } from 'waldur-js-client';

/** The rule a call sets on a request of ``componentType`` of an offering. */
export const findComponentRule = (
  rules: CallOfferingComponentBounds[] | undefined,
  requestedOfferingUuid: string,
  componentType: string,
): CallOfferingComponentBounds | undefined =>
  (rules ?? []).find(
    (rule) =>
      rule.requested_offering_uuid === requestedOfferingUuid &&
      rule.component_type === componentType,
  );

/** The component types of the offering whose amount the call fixes. */
export const fixedRuleComponents = (
  rules: CallOfferingComponentBounds[] | undefined,
  requestedOfferingUuid: string,
): Set<string> =>
  new Set(
    (rules ?? [])
      .filter(
        (rule) =>
          rule.is_fixed &&
          rule.requested_offering_uuid === requestedOfferingUuid,
      )
      .map((rule) => rule.component_type),
  );

/** "500 core-hours", or the bare number for a component counted in units. */
export const formatComponentAmount = (
  value: number | string | null | undefined,
  unit?: string | null,
) => {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const amount = Number(value).toLocaleString();
  return unit ? `${amount} ${unit}` : amount;
};

/** The help text a request is held to by its component rule, or undefined. */
export const formatRuleBounds = (
  rule: CallOfferingComponentBounds | undefined,
): string | undefined => {
  if (!rule) {
    return undefined;
  }
  const unit = rule.measured_unit;
  if (rule.is_fixed) {
    return translate('Fixed at {amount}.', {
      amount: formatComponentAmount(rule.default_amount, unit),
    });
  }
  const low = rule.min_per_proposal;
  const high = rule.max_per_proposal;
  if (low !== null && high !== null) {
    return translate('Between {low} and {high}.', {
      low: formatComponentAmount(low, unit),
      high: formatComponentAmount(high, unit),
    });
  }
  if (low !== null) {
    return translate('At least {low}.', {
      low: formatComponentAmount(low, unit),
    });
  }
  if (high !== null) {
    return translate('At most {high}.', {
      high: formatComponentAmount(high, unit),
    });
  }
  return undefined;
};

/**
 * The field-level check a requested amount is held to by its rule, or
 * undefined where the rule bounds nothing or fixes the amount (the form sets
 * a fixed amount itself). An empty amount passes, as the offering's own
 * minimum does: whether a component may be left out is the backend's call.
 */
export const getRuleBoundsValidator = (
  rule: CallOfferingComponentBounds | undefined,
): ((value: unknown) => string | undefined) | undefined => {
  if (!rule || rule.is_fixed) {
    return undefined;
  }
  const low = rule.min_per_proposal;
  const high = rule.max_per_proposal;
  if (low === null && high === null) {
    return undefined;
  }
  const message = translate('Outside what the call allows. {bounds}', {
    bounds: formatRuleBounds(rule),
  });
  return (value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    const amount = Number(value);
    if (Number.isNaN(amount)) {
      return undefined;
    }
    if (low !== null && amount < low) {
      return message;
    }
    if (high !== null && amount > high) {
      return message;
    }
    return undefined;
  };
};
