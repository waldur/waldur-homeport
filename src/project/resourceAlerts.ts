import { Resource } from 'waldur-js-client';

import {
  getAttribution,
  getNonPolicyReason,
  isResourcePaused,
  PolicyAttribution,
} from '@/marketplace/resources/details/ResourceFlags';

export type RestrictionField =
  'paused' | 'downscaled' | 'restrict_member_access';

/** Resources under one restriction for one reason. */
export interface RestrictionGroup {
  key: string;
  field: RestrictionField;
  resources: Resource[];
  /** The policy that set it; null when something else did. */
  attribution: PolicyAttribution | null;
  /** Why it is set when no policy did. */
  reason: string;
  /** Set by a policy or a usage limit, not by hand or by an end date. */
  overLimit: boolean;
}

// As for the badges on the resource itself: a flag the offering does not act
// on restricts nothing.
const isInEffect = (resource: Resource, field: RestrictionField) => {
  const options = resource.offering_plugin_options as any;
  switch (field) {
    case 'paused':
      return isResourcePaused(resource);
    case 'downscaled':
      return resource.downscaled && options?.supports_downscaling === true;
    case 'restrict_member_access':
      return resource.restrict_member_access;
  }
};

/** One group per policy, and one per reason where no policy set the flag. */
export const groupRestrictions = (
  field: RestrictionField,
  resources: Resource[],
): RestrictionGroup[] => {
  const groups = new Map<string, RestrictionGroup>();
  for (const resource of resources) {
    if (!isInEffect(resource, field)) continue;
    const attribution = getAttribution(resource, field);
    const reason = attribution ? '' : getNonPolicyReason(resource, field);
    const key = `${field}:${attribution?.policy_uuid ?? reason}`;
    const group = groups.get(key);
    if (group) {
      group.resources.push(resource);
    } else {
      groups.set(key, {
        key,
        field,
        resources: [resource],
        attribution,
        reason,
        overLimit:
          Boolean(attribution) || resource.usage_limit_restriction === field,
      });
    }
  }
  return [...groups.values()];
};

/** Resources whose end date is before `today` (ISO date) and that still exist.
 * One paused for its grace period is listed as paused, which gives that as
 * the reason; one already being terminated needs no attention. */
export const getOverdueResources = (
  resources: Resource[],
  today: string,
): Resource[] =>
  resources.filter(
    (resource) =>
      resource.end_date &&
      resource.end_date < today &&
      resource.state !== 'Terminating' &&
      !(resource.is_in_grace_period && isResourcePaused(resource)),
  );
