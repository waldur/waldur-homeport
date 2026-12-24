import {
  ArrowsInSimpleIcon,
  CalendarXIcon,
  ClockCountdownIcon,
  PauseCircleIcon,
  WarningCircleIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import { Resource } from 'waldur-js-client';

import { Tooltip } from 'waldur-ui';
import { Badge } from 'waldur-ui';

import { formatDate, formatMediumDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';

export interface PolicyAttribution {
  /** Who set the flag when no policy did. */
  source?: 'staff' | 'grace_period' | 'usage_limit';
  policy_class?: string;
  policy_uuid?: string;
  action?: string;
  scope_name?: string;
  timestamp?: string;
  limit_cost?: string;
}

const getEntry = (
  resource: Resource,
  field: string,
): PolicyAttribution | undefined => {
  const attrs = resource.attributes as Record<string, unknown> | undefined;
  const pa = attrs?.['_policy_attribution'] as
    Record<string, PolicyAttribution> | undefined;
  return pa?.[field];
};

export const getAttribution = (
  resource: Resource,
  field: string,
): PolicyAttribution | null => {
  const entry = getEntry(resource, field);
  // Only a policy's request explains a flag that is set. An entry with a
  // source names no policy, and one a policy wrote when it lifted the flag (a
  // ``reset_*`` action) outlives that lift: the flag was set again later.
  if (!entry?.policy_class || entry.action?.startsWith('reset_')) {
    return null;
  }
  return entry;
};

/** Why the grace period holds the resource paused, or null when it does not.
 *
 * The entry's source decides. Without one (a pause from before the grace
 * period recorded itself, or attributes the API withholds from read-only
 * grants), a pause no policy explains is taken for the grace period's while the
 * resource is in it.
 */
export const getGracePeriodPauseReason = (
  resource: Resource,
  field: string,
): string | null => {
  if (field !== 'paused') return null;
  if (getAttribution(resource, field)) return null;
  const source = getEntry(resource, field)?.source;
  if (source ? source !== 'grace_period' : !resource.is_in_grace_period) {
    return null;
  }
  if (!resource.is_in_grace_period) {
    // The same hold keeps the resource paused until it is terminated.
    return translate(
      'Paused because the end date of this resource or its project has passed.',
    );
  }
  return resource.grace_period_end_date
    ? translate(
        'Paused because this resource is in its grace period, which ends on {date}.',
        { date: formatDate(resource.grace_period_end_date) },
      )
    : translate('Paused because this resource is in its grace period.');
};

/** Whether the record says staff set the flag. Without a record, or for a
 * reader it is withheld from, anything may have set it. */
export const isSetByStaff = (resource: Resource, field: string): boolean =>
  getEntry(resource, field)?.source === 'staff';

/** Why a flag no policy explains is set (``getAttribution`` is null). Empty
 * when that is not known. */
export const getNonPolicyReason = (
  resource: Resource,
  field: string,
): string =>
  resource.usage_limit_restriction === field
    ? translate('Set automatically because reported usage reached the limit')
    : (getGracePeriodPauseReason(resource, field) ??
      (isSetByStaff(resource, field) ? translate('Manually set') : ''));

export const POLICY_LABELS: Record<string, string> = {
  ProjectEstimatedCostPolicy: 'Project cost policy',
  CustomerEstimatedCostPolicy: 'Organization cost policy',
  CustomerComponentUsagePolicy: 'Organization usage policy',
  OfferingEstimatedCostPolicy: 'Offering cost policy',
  OfferingUsagePolicy: 'Offering usage policy',
  SlurmPeriodicUsagePolicy: 'SLURM usage policy',
};

const formatAttribution = (attr: PolicyAttribution): string => {
  const policyType = attr.policy_class
    ? POLICY_LABELS[attr.policy_class] || attr.policy_class
    : translate('policy');
  const parts = [policyType];
  if (attr.scope_name) {
    parts.push(`(${attr.scope_name})`);
  }
  if (attr.limit_cost) {
    parts.push(`— ${translate('limit')}: ${attr.limit_cost}`);
  }
  if (attr.timestamp) {
    parts.push(translate('on'), formatMediumDateTime(attr.timestamp));
  }
  return parts.join(' ');
};

/** Who or what set a flag, in one line. */
export const getFlagReason = (resource: Resource, field: string): string => {
  const attribution = getAttribution(resource, field);
  return attribution
    ? formatAttribution(attribution)
    : getNonPolicyReason(resource, field);
};

/** Whether the resource is paused in a way its offering acts on. */
export const isResourcePaused = (resource: Resource): boolean =>
  Boolean(resource.paused) &&
  (resource.offering_plugin_options as any)?.supports_pausing === true;

const FlagBadge = ({
  resource,
  field,
  variant,
  icon,
  label,
}: {
  resource: Resource;
  field: string;
  variant: 'danger';
  icon: React.ReactNode;
  label: string;
  tipId?: string;
}) => {
  const badge = (
    <Badge
      variant={variant}
      size="sm"
      leftIcon={icon}
      shape="pill"
      tone="outline"
    >
      {label}
    </Badge>
  );

  return (
    <Tooltip label={getFlagReason(resource, field)}>
      <span>{badge}</span>
    </Tooltip>
  );
};

const LifecycleBadge = ({
  variant,
  icon,
  label,
  tooltip,
}: {
  variant: 'warning' | 'danger';
  icon: React.ReactNode;
  label: string;
  tooltip: string;
  tipId?: string;
}) => (
  <Tooltip label={tooltip}>
    <Badge
      variant={variant}
      size="sm"
      leftIcon={icon}
      shape="pill"
      tone="outline"
    >
      {label}
    </Badge>
  </Tooltip>
);

const TERMINAL_STATES = new Set(['Terminated', 'Terminating']);

export const isResourceTerminal = (state?: string) =>
  TERMINAL_STATES.has(state as string);

export const ResourceFlags = ({
  resource,
  hidePaused = false,
}: {
  resource: Resource;
  /** Set where the resource's state, shown next to it, already says Paused. */
  hidePaused?: boolean;
}) => {
  const pluginOptions = resource.offering_plugin_options as any;
  const supportsDownscaling = pluginOptions?.supports_downscaling === true;

  const today = new Date();
  // Grace-aware termination date: the earliest of the resource end date and
  // the project end date, each plus the length the offering resolves.
  const resourceEffectiveEnd = resource.resource_effective_end_date
    ? new Date(resource.resource_effective_end_date)
    : null;
  const resourceEnd = resource.end_date ? new Date(resource.end_date) : null;
  const isTerminal = isResourceTerminal(resource.state);
  const inGrace = resource.is_in_grace_period === true;

  const showInGrace = inGrace && !isTerminal;
  // The termination date the offering resolves, including an explicit 0 that
  // ignores the project grace. A resource whose own end date is that date
  // keeps the Overdue badge.
  const expiredOn = resource.resource_effective_end_date;
  const expiredDate = expiredOn ? new Date(expiredOn) : null;
  const showExpired =
    !showInGrace &&
    !isTerminal &&
    !!expiredDate &&
    expiredDate < today &&
    resource.end_date !== expiredOn;
  const showConflict =
    !isTerminal &&
    resourceEnd &&
    resourceEffectiveEnd &&
    resourceEnd > resourceEffectiveEnd;
  // Overdue is the remaining case: the resource's own end date is the
  // termination date and it has passed. Once Expired applies, that badge
  // already says the resource is waiting to be terminated.
  const showOverdue =
    !showExpired &&
    !inGrace &&
    !!resourceEnd &&
    resourceEnd < today &&
    !isTerminal;
  const graceEndsOn =
    resource.grace_period_end_date || resource.resource_effective_end_date;

  return (
    <>
      {resource.restrict_member_access && (
        <FlagBadge
          resource={resource}
          field="restrict_member_access"
          variant="danger"
          icon={<XCircleIcon weight="bold" />}
          label={translate('Access restricted')}
          tipId="flag-restrict-member"
        />
      )}
      {!hidePaused && isResourcePaused(resource) && (
        <FlagBadge
          resource={resource}
          field="paused"
          variant="danger"
          icon={<PauseCircleIcon weight="bold" />}
          label={translate('Paused')}
          tipId="flag-paused"
        />
      )}
      {supportsDownscaling && resource.downscaled && (
        <FlagBadge
          resource={resource}
          field="downscaled"
          variant="danger"
          icon={<ArrowsInSimpleIcon weight="bold" />}
          label={translate('Downscaled')}
          tipId="flag-downscaled"
        />
      )}
      {showInGrace && (
        <LifecycleBadge
          variant="warning"
          icon={<ClockCountdownIcon weight="bold" />}
          label={translate('In grace')}
          tooltip={translate(
            'This resource is in its grace period. It will be terminated on {date}.',
            { date: graceEndsOn ? formatDate(graceEndsOn) : '' },
          )}
          tipId="flag-in-grace"
        />
      )}
      {showExpired && (
        <LifecycleBadge
          variant="danger"
          icon={<WarningCircleIcon weight="bold" />}
          label={translate('Expired')}
          tooltip={translate(
            'The termination date ({date}) has passed. This resource is scheduled for termination.',
            { date: formatDate(expiredOn) },
          )}
          tipId="flag-expired"
        />
      )}
      {showConflict && (
        <LifecycleBadge
          variant="warning"
          icon={<CalendarXIcon weight="bold" />}
          label={translate('Ends with project')}
          tooltip={translate(
            'Resource end date ({resourceEnd}) extends past project effective end ({projectEnd}). Will be terminated with the project.',
            {
              resourceEnd: formatDate(resource.end_date),
              projectEnd: formatDate(resource.resource_effective_end_date),
            },
          )}
          tipId="flag-ends-with-project"
        />
      )}
      {showOverdue && (
        <LifecycleBadge
          variant="danger"
          icon={<WarningCircleIcon weight="bold" />}
          label={translate('Overdue')}
          tooltip={translate(
            'Resource end date ({date}) has passed but it is still active. Awaiting termination.',
            { date: formatDate(resource.end_date) },
          )}
          tipId="flag-overdue"
        />
      )}
    </>
  );
};
