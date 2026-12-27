import { Offering, PublicOfferingDetails } from 'waldur-js-client';

import { translate } from '@/i18n';
import { INSTANCE_TYPE, VOLUME_TYPE } from '@/openstack/constants';

type OfferingLinks = Pick<Offering, 'parent_uuid' | 'scope_uuid' | 'type'>;

// As marketplace_openstack.utils.is_aggregate_offering: only the per-tenant
// types have aggregates.
const AGGREGATED_TYPES = [INSTANCE_TYPE, VOLUME_TYPE];

/**
 * An offering that stands for its siblings in the catalog, such as the one
 * VM entry for every tenant of an OpenStack cloud: a VM or volume offering
 * with a parent and no scope. It cannot be ordered itself; the order form
 * picks one sibling.
 */
export const isAggregateOffering = (offering: OfferingLinks) =>
  AGGREGATED_TYPES.includes(offering?.type) &&
  Boolean(offering?.parent_uuid) &&
  !offering?.scope_uuid;

/**
 * Whether the order form, opened for this offering, lets the user choose the
 * offering to order: from a shared entry, or from an aggregate (whose sharing
 * follows its cloud's). A tenant's own offering, opened from the tenant page,
 * keeps its tenant.
 */
export const isOfferingChoiceEntry = (
  offering: OfferingLinks & Pick<Offering, 'shared'>,
) => Boolean(offering?.shared) || isAggregateOffering(offering);

/** The step in which the VM and volume forms choose the tenant's offering. */
export const CLOUD_REGION_STEP_ID = 'step-cloud-region';

/**
 * Why the order form cannot be submitted with this offering: an order goes to
 * one tenant's own offering, never to the entry standing for all of them.
 *
 * Checked by the deploy form as a whole (its `validate`), not by the field: a
 * field registers silently on its first render, so a field-level error never
 * reached the Create button until some other value changed.
 */
export const getOfferingChoiceError = (offering?: OfferingLinks) =>
  offering && isAggregateOffering(offering)
    ? translate('Choose the private cloud to create this in.')
    : undefined;

/** Whether a tenant's offering can be ordered into now: an erred one cannot. */
export const isTenantUsable = (offering: {
  scope_state?: PublicOfferingDetails['scope_state'];
}) => !offering.scope_state || offering.scope_state === 'OK';
