import { translate } from '@/i18n';

export const getVersionsBehindLabel = (count: number) =>
  count === 1
    ? translate('1 version behind')
    : translate('{count} versions behind', { count });

/**
 * Oldest release in a security alert. The version endpoint lists fixing
 * releases oldest first; later releases include that fix, so the banner
 * names this one instead of every release that repeated the flag.
 */
export const getEarliestSecurityRelease = (
  versions: Array<{ version: string }>,
) => versions[0]?.version;
