import {
  Offering,
  OfferingOptions,
  OfferingReleaseStatusEnum,
  ReleaseStabilityEnum,
  ReleaseUpgradePolicyEnum,
} from 'waldur-js-client';

import { BadgeVariant } from 'waldur-ui';

import { translate } from '@/i18n';

// Least to most stable, as the backend ranks them for
// release_minimum_stability.
const STABILITY_RANK: Record<ReleaseStabilityEnum, number> = {
  alpha: 0,
  beta: 1,
  rc: 2,
  stable: 3,
};

/** Whether a release is at least as stable as the offering's minimum. */
export const isAtLeastAsStable = (
  stability: ReleaseStabilityEnum,
  minimum: ReleaseStabilityEnum = 'stable',
): boolean =>
  (STABILITY_RANK[stability] ?? -1) >= (STABILITY_RANK[minimum] ?? 3);

interface ReleaseLike {
  version: string;
  status?: OfferingReleaseStatusEnum;
  stability: ReleaseStabilityEnum;
}

/**
 * The releases an order may name: available ones at least as stable as the
 * offering's minimum. Kept in the order given, which the API sorts newest
 * first by SemVer.
 */
export const getOrderableReleases = <T extends ReleaseLike>(
  releases: T[],
  minimum?: ReleaseStabilityEnum | null,
): T[] =>
  releases.filter(
    (release) =>
      (release.status ?? 'available') === 'available' &&
      isAtLeastAsStable(release.stability, minimum || 'stable'),
  );

/**
 * The release an order form starts with: the newest stable one, or the newest
 * of those offered when none is stable.
 */
export const getDefaultRelease = <T extends ReleaseLike>(
  releases: T[],
): T | undefined =>
  releases.find((release) => release.stability === 'stable') ?? releases[0];

/** What the offering calls a release, "Release" when it names nothing. */
export const getReleaseLabel = (label?: string | null): string =>
  label?.trim() || translate('Release');

/**
 * The label of the offering's release option, the order input of the
 * `release` type, which is what the offering calls a release; empty without
 * one.
 */
export const getReleaseOptionLabel = (
  options?: Pick<OfferingOptions, 'options'> | null,
): string =>
  Object.values(options?.options || {}).find(
    (option) => option?.type === 'release',
  )?.label ?? '';

export const getStabilityLabel = (stability: ReleaseStabilityEnum): string =>
  ({
    stable: translate('Stable'),
    rc: translate('Release candidate'),
    beta: translate('Beta'),
    alpha: translate('Alpha'),
  })[stability] ?? stability;

export const getStabilityVariant = (
  stability: ReleaseStabilityEnum,
): BadgeVariant =>
  (
    ({
      stable: 'success',
      rc: 'blue',
      beta: 'warning',
      alpha: 'orange',
    }) as Record<ReleaseStabilityEnum, BadgeVariant>
  )[stability] ?? 'neutral';

export const getStatusLabel = (status: OfferingReleaseStatusEnum): string =>
  status === 'deprecated' ? translate('Deprecated') : translate('Available');

export const getStabilityOptions = () =>
  (['stable', 'rc', 'beta', 'alpha'] as ReleaseStabilityEnum[]).map(
    (value) => ({ value, label: getStabilityLabel(value) }),
  );

export const getUpgradePolicyOptions = (): {
  value: ReleaseUpgradePolicyEnum;
  label: string;
}[] => [
  {
    value: 'any',
    label: translate('Any — a resource may move to any release'),
  },
  {
    value: 'minor',
    label: translate('Minor — only within the same major version'),
  },
  {
    value: 'patch',
    label: translate('Patch — only within the same major.minor version'),
  },
  {
    value: 'none',
    label: translate('None — a resource keeps the release it was ordered with'),
  },
];

/**
 * A release travels as `release_version`, a name the backend reserves: in a
 * create order's attributes, then in the resource's options, which hold the
 * release it runs. A release change is an option change that holds only it:
 * `old_options.release_version` → `new_options.release_version`.
 */
export const RELEASE_ATTRIBUTE = 'release_version';

// The same offering gives the same object, so that the order form does not
// rebuild its steps on every render.
const orderFormOfferings = new WeakMap<object, unknown>();

/**
 * `offering` as the order form shows it: a release option, the input of the
 * `release` type, asks for nothing while the offering publishes no releases,
 * so it is left out of the inputs, as the backend ignores it.
 */
export const getOfferingForOrderForm = <
  T extends Pick<Offering, 'options' | 'plugin_options'>,
>(
  offering: T,
): T => {
  const options = offering?.options;
  const releaseKeys = Object.entries(options?.options || {})
    .filter(([, option]) => option?.type === 'release')
    .map(([key]) => key);
  if (!releaseKeys.length || offering.plugin_options?.releases_enabled) {
    return offering;
  }
  const cached = orderFormOfferings.get(offering);
  if (cached) {
    return cached as T;
  }
  const result = {
    ...offering,
    options: {
      ...options,
      order: (options.order || []).filter((key) => !releaseKeys.includes(key)),
      options: Object.fromEntries(
        Object.entries(options.options).filter(
          ([key]) => !releaseKeys.includes(key),
        ),
      ),
    },
  };
  orderFormOfferings.set(offering, result);
  return result;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** The release that order attributes or resource options name, empty for none. */
export const getReleaseOf = (values: unknown): string => {
  const value = asRecord(values)[RELEASE_ATTRIBUTE];
  return typeof value === 'string' ? value : '';
};

/** The releases a release-change order moves a resource from and to. */
export const getReleaseChange = (
  attributes: unknown,
): { from: string; to: string } => ({
  from: getReleaseOf(asRecord(attributes).old_options),
  to: getReleaseOf(asRecord(attributes).new_options),
});
