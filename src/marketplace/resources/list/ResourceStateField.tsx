import { capitalize, lowerCase } from 'es-toolkit/compat';
import { Resource, ResourceFieldEnum } from 'waldur-js-client';

import { BadgeShape, BadgeTone, BadgeVariant } from 'waldur-ui';

import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';
import {
  getFlagReason,
  isResourcePaused,
} from '@/marketplace/resources/details/ResourceFlags';

// Runtime states of a stopped resource, as each backend reports them:
// OpenStack SHUTOFF, VMware POWERED_OFF, and so on.
const STOPPED_RUNTIME_STATES = [
  'SHUTOFF',
  'STOPPED',
  'SUSPENDED',
  'POWERED_OFF',
];

const formatState = (state: string) =>
  state === 'OK' ? state : capitalize(lowerCase(state));

// The cloud reports a broken object in its own words: Nova ERROR, Cinder
// error, error_extending, error_deleting and so on.
const isErrorRuntimeState = (runtimeState?: string) =>
  runtimeState === 'ERRED' || /^error/i.test(runtimeState ?? '');

/**
 * Why the resource counts as erred, or null when it does not. Checked from
 * the most specific layer to the least: what the cloud reports, then the
 * backend object Waldur keeps for it, then the marketplace resource itself.
 */
export const getResourceErrorReason = (resource: Resource): string | null => {
  const runtimeState = resource.backend_metadata?.runtime_state;
  const backendState = resource.backend_metadata?.state;
  if (isErrorRuntimeState(runtimeState)) {
    return translate('The provider reports this resource as {state}.', {
      state: formatState(runtimeState),
    });
  }
  if (backendState === 'ERRED' || backendState === 'Erred') {
    return translate('An operation on the provider side failed.');
  }
  if (resource.state === 'Erred') {
    return translate('The last operation on this resource failed.');
  }
  return null;
};

/** What the state reads besides `state` itself: whether the resource is paused,
 * and why. A list that names its fields has to ask for these. */
export const RESOURCE_STATE_FIELDS = [
  'state',
  'backend_metadata',
  'paused',
  'offering_plugin_options',
  'attributes',
  'usage_limit_restriction',
  'is_in_grace_period',
  'grace_period_end_date',
] as const satisfies readonly ResourceFieldEnum[];

const isResourceActive = (resource: Resource) => {
  const backendState = resource.backend_metadata?.state;
  return (
    ['Creating', 'Updating', 'Terminating'].includes(resource.state) ||
    Boolean(backendState && !['OK', 'ERRED', 'Deleted'].includes(backendState))
  );
};

/**
 * Whether the state reads Paused: a paused resource that is otherwise fine. An
 * operation in progress or a failure says more, so those keep their own label.
 */
export const isStateShownAsPaused = (resource: Resource): boolean =>
  resource.state === 'OK' &&
  isResourcePaused(resource) &&
  !isResourceActive(resource) &&
  !getResourceErrorReason(resource);

/** The state as exported: the same word the badge shows for a paused one. */
export const getResourceStateExport = (resource: Resource): string =>
  isStateShownAsPaused(resource)
    ? translate('Paused')
    : resource.backend_metadata?.runtime_state ||
      resource.backend_metadata?.state ||
      resource.state;

export const getResourceStateVariant = (resource: Resource): BadgeVariant => {
  if (getResourceErrorReason(resource)) {
    return 'danger';
  }
  if (isStateShownAsPaused(resource)) {
    // As the Paused badge and the bar on the resource's page.
    return 'danger';
  }
  const runtimeState = resource.backend_metadata?.runtime_state;
  const backendState = resource.backend_metadata?.state;
  if (resource.state === 'Terminated' || backendState === 'Deleted') {
    return 'warning';
  }
  return STOPPED_RUNTIME_STATES.includes(runtimeState) ? 'neutral' : 'success';
};

export const ResourceStateField = ({
  resource,
  shape,
  tone,
  hasBullet,
  size,
}: {
  resource: Resource;
  shape?: BadgeShape;
  tone?: BadgeTone;
  hasBullet?: boolean;
  size?: 'sm' | 'lg';
}) => {
  const runtimeState = resource.backend_metadata?.runtime_state;
  const backendState = resource.backend_metadata?.state;
  const isActive = isResourceActive(resource);
  const isPaused = isStateShownAsPaused(resource);

  // Label, colour and tooltip all follow the same decision, so a red badge
  // never carries a healthy label such as OK or Active.
  const errorReason = getResourceErrorReason(resource);
  const label = errorReason
    ? translate('Erred')
    : isPaused
      ? translate('Paused')
      : formatState(runtimeState || backendState || resource.state);
  const tooltip = errorReason
    ? [errorReason, resource.error_message].filter(Boolean).join(' ')
    : isPaused
      ? getFlagReason(resource, 'paused')
      : resource.backend_metadata?.action
        ? translate('{action} in progress', {
            action: resource.backend_metadata.action,
          })
        : '';
  return (
    <StateIndicator
      label={label}
      variant={getResourceStateVariant(resource)}
      active={isActive}
      shape={shape}
      tone={tone}
      hasBullet={hasBullet}
      size={size}
      tooltip={tooltip}
      data-testid="state-indicator"
    />
  );
};
