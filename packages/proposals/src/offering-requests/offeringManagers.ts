import { ProviderRequestedOffering } from 'waldur-js-client';

type TeamCounts = Pick<
  ProviderRequestedOffering,
  'offering_managers_count' | 'team_steps_count' | 'state'
>;

/**
 * Whether the call hands work to the offering's team and nobody is on it.
 * Only offering managers count: the provider organisation's owners answer
 * requests but do not assess.
 */
export const needsOfferingManagers = (row: TeamCounts): boolean =>
  row.state !== 'canceled' &&
  row.team_steps_count > 0 &&
  row.offering_managers_count === 0;
