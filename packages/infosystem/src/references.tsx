import { FC } from 'react';
import { getDateLocale } from 'waldur-i18n-runtime';
import { formatJsxTemplate, translate } from 'waldur-i18n-runtime';
import type { InfosystemEnvironmentRef } from 'waldur-js-client';
import { Badge } from 'waldur-ui';
import { AppLink } from 'waldur-ui';

/*
 * Shared components: a reference in one infosystem uses a component that
 * another infosystem of the organization owns.
 */

/** "1 other infosystem", "3 other infosystems". */
const formatOtherInfosystemCount = (count: number) =>
  count === 1
    ? translate('1 other infosystem')
    : translate('{count} other infosystems', { count });

/** "1 more", "3 more", after names. */
const formatMoreCount = (count: number) => translate('{count} more', { count });

/**
 * The infosystems that use a component, in a sentence: "A, B and 2 more",
 * or "2 other infosystems" when none of them may be named to the user.
 */
export const formatInfosystemNames = (
  refs: InfosystemEnvironmentRef[] = [],
  hiddenCount = 0,
): string => {
  const names = refs.map((ref) => ref.name);
  if (!names.length) {
    return hiddenCount ? formatOtherInfosystemCount(hiddenCount) : '';
  }
  const items = hiddenCount ? [...names, formatMoreCount(hiddenCount)] : names;
  return new Intl.ListFormat(getDateLocale(), {
    type: 'conjunction',
  }).format(items);
};

/**
 * What deleting a component, or a whole infosystem, does to the infosystems
 * that use it: "A and B use it; their references will be broken." Null when
 * nothing refers to it.
 */
export const getBrokenReferencesWarning = (
  refs: InfosystemEnvironmentRef[] = [],
  hiddenCount = 0,
  of: 'component' | 'infosystem' = 'component',
): string | null => {
  const total = refs.length + hiddenCount;
  if (!total) return null;
  const names = formatInfosystemNames(refs, hiddenCount);
  if (of === 'infosystem') {
    return total === 1
      ? translate(
          '{names} uses components of it; those references will be broken.',
          { names },
        )
      : translate(
          '{names} use components of it; those references will be broken.',
          { names },
        );
  }
  return total === 1
    ? translate('{names} uses it; its reference will be broken.', { names })
    : translate('{names} use it; their references will be broken.', {
        names,
      });
};

/** "Used by A, B and 2 more", for a component others refer to. */
export const formatUsedBy = (
  refs: InfosystemEnvironmentRef[] = [],
  hiddenCount = 0,
) => {
  const names = formatInfosystemNames(refs, hiddenCount);
  return names ? translate('Used by {names}', { names }) : null;
};

/** "Also used by A and B", for a shared component in its owner's estimate. */
export const formatAlsoUsedBy = (
  refs: InfosystemEnvironmentRef[] = [],
  hiddenCount = 0,
) =>
  translate('Also used by {names}', {
    names: formatInfosystemNames(refs, hiddenCount),
  });

const getBrokenReferenceLabel = () => translate('Broken reference');

export const getBrokenReferenceDescription = () =>
  translate('The component it referred to was deleted.');

/** What a reference is, in a word: the kind label of a reference. */
const getSharedFromLabel = (infosystemName: string | null) =>
  infosystemName
    ? translate('Shared from {infosystem}', { infosystem: infosystemName })
    : translate('Shared from another infosystem');

export interface ReferenceTarget {
  infosystemUuid?: string | null;
  infosystemName?: string | null;
  componentName?: string | null;
  broken?: boolean | null;
}

/**
 * Where a reference's component lives: "registry-lb in <infosystem>" or
 * "Shared from <infosystem>", linking to the owner infosystem, or "Broken
 * reference" once its component is gone. The owner is named only to a user
 * who may see it. `withBadge` leads with a "Shared" badge, for a place that
 * does not say the kind already.
 */
export const SharedFrom: FC<
  ReferenceTarget & { showComponent?: boolean; withBadge?: boolean }
> = ({
  infosystemUuid,
  infosystemName,
  componentName,
  broken,
  showComponent,
  withBadge,
}) => {
  if (broken) {
    return (
      <Badge
        variant="danger"
        tooltip={getBrokenReferenceDescription()}
        data-testid="broken-reference"
      >
        {getBrokenReferenceLabel()}
      </Badge>
    );
  }
  if (!infosystemUuid || !infosystemName) {
    return <span data-testid="shared-from">{getSharedFromLabel(null)}</span>;
  }
  const link = (
    <AppLink
      to="infosystem.dashboard"
      params={{ infosystem_uuid: infosystemUuid }}
      className="text-brand-secondary hover:underline"
    >
      {infosystemName}
    </AppLink>
  );
  return (
    <span
      className="inline-flex flex-wrap items-center gap-1"
      data-testid="shared-from"
    >
      {withBadge && <Badge variant="info">{translate('Shared')}</Badge>}
      <span>
        {showComponent && componentName
          ? translate(
              '{component} in {infosystem}',
              { component: componentName, infosystem: link },
              formatJsxTemplate,
            )
          : translate(
              'Shared from {infosystem}',
              { infosystem: link },
              formatJsxTemplate,
            )}
      </span>
    </span>
  );
};
