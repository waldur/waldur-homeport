import { translate } from '@/i18n';

/*
 * Counted nouns of the infosystem pages. translate() has no plural forms, so
 * each count picks its own message: one for 1, one for every other number.
 */

export const formatResourceCount = (count: number) =>
  count === 1
    ? translate('1 resource')
    : translate('{count} resources', { count });

export const formatComponentCount = (count: number) =>
  count === 1
    ? translate('1 component')
    : translate('{count} components', { count });

export const formatChangeCount = (count: number) =>
  count === 1 ? translate('1 change') : translate('{count} changes', { count });

export const formatLikelyConnectionCount = (count: number) =>
  count === 1
    ? translate('1 likely connection')
    : translate('{count} likely connections', { count });

/** After a count of likely connections: "3 weak ones". */
export const formatWeakOnesCount = (count: number) =>
  count === 1
    ? translate('1 weak one')
    : translate('{count} weak ones', { count });
