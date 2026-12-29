import { translate } from 'waldur-i18n-runtime';
import { OfferingOptions, OptionGroupEnum } from 'waldur-js-client';

/**
 * The groups an offering's order inputs fall into, in the order the order
 * form shows them, one step each. Mirrors OPTION_GROUPS in waldur-mastermind
 * (common/serializers.py).
 */
export const OPTION_GROUPS: OptionGroupEnum[] = [
  'main',
  'compute',
  'networking',
  'access',
  'storage',
  'addons',
  'credentials',
  'security',
  'support',
  'billing',
  'advanced',
];

export const getOptionGroupLabel = (group: OptionGroupEnum): string =>
  ({
    main: translate('Main'),
    compute: translate('Cluster / Compute'),
    networking: translate('Networking'),
    access: translate('Access configuration'),
    storage: translate('Storage & backups'),
    addons: translate('Add-ons'),
    credentials: translate('Credentials'),
    security: translate('Security & compliance'),
    support: translate('Contacts & support'),
    billing: translate('Billing & contract'),
    advanced: translate('Advanced'),
  })[group] ?? translate('Main');

/** An input's group; main when it names none, or one Waldur does not know. */
export const getOptionGroup = (
  option: { group?: string } | null | undefined,
): OptionGroupEnum =>
  OPTION_GROUPS.includes(option?.group as OptionGroupEnum)
    ? (option.group as OptionGroupEnum)
    : 'main';

/** The groups that hold inputs, in their order, each with its input keys. */
export const getOptionGroupKeys = (
  options: OfferingOptions | undefined,
): Array<{ group: OptionGroupEnum; keys: string[] }> => {
  const order = options?.order || [];
  return OPTION_GROUPS.map((group) => ({
    group,
    keys: order.filter(
      (key) => getOptionGroup(options?.options?.[key]) === group,
    ),
  })).filter(({ keys }) => keys.length > 0);
};
