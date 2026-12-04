import { CloudIcon } from '@phosphor-icons/react';
import { PublicOfferingDetails } from 'waldur-js-client';

import { Badge, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';

type AggregateCount = Partial<
  Pick<PublicOfferingDetails, 'aggregated_offering_count' | 'parent_name'>
>;

/** For an entry standing for a cloud's tenants: how many of them there are. */
export const getTenantCountLabel = ({
  aggregated_offering_count: count,
}: AggregateCount) =>
  count === 0
    ? translate('No private cloud yet')
    : count === 1
      ? translate('1 private cloud')
      : translate('{count} private clouds', { count });

/**
 * Shown on the VM and volume entries of a cloud: one card stands for every
 * tenant of it the user can order into, and the order form picks one.
 */
export const TenantCountBadge = ({
  offering,
}: {
  offering: AggregateCount;
}) => {
  const count = offering.aggregated_offering_count;
  if (count === null || count === undefined) return null;
  return (
    <Tooltip
      label={
        count === 0
          ? translate('Order a private cloud in {cloud} first.', {
              cloud: offering.parent_name,
            })
          : translate(
              'You choose the private cloud in {cloud} to create it in when ordering.',
              { cloud: offering.parent_name },
            )
      }
    >
      <Badge
        variant={count === 0 ? 'neutral' : 'primary'}
        leftIcon={<CloudIcon size={12} weight="bold" />}
        tone="outline"
        className="font-normal"
      >
        {getTenantCountLabel(offering)}
      </Badge>
    </Tooltip>
  );
};
