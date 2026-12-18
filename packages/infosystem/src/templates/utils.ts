import { translate } from 'waldur-i18n-runtime';

const getTierLabel = (tier: string) =>
  ({
    small: translate('Small'),
    medium: translate('Medium'),
    large: translate('Large'),
  })[tier] ?? tier;

export const getTierOptions = () =>
  (['small', 'medium', 'large'] as const).map((value) => ({
    value,
    label: getTierLabel(value),
  }));

export interface CategoryComponentRef {
  type: string;
  name: string;
  measured_unit: string;
}

/**
 * A function's sizing as people read it, "4 vCPU · 8 GB RAM", in the
 * names and units of its category's components where the template has
 * them.
 */
export const formatSizing = (
  sizing: Record<string, number> | undefined,
  components?: CategoryComponentRef[],
) =>
  Object.entries(sizing || {})
    .map(([type, amount]) => {
      const component = components?.find((item) => item.type === type);
      if (!component) return `${amount} ${type}`;
      const unit = component.measured_unit;
      return unit && unit.toLowerCase() !== 'cores'
        ? `${amount} ${unit} ${component.name}`
        : `${amount} ${component.name}`;
    })
    .join(' · ');
