import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { marketplaceOfferingUsersCount } from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import { fetchResultCount } from '@/core/api';
import { SHORT_STALE_TIME } from '@/core/constants';
import { translate } from '@/i18n';
import { useFilteredNavigation } from '@/table/useFilteredNavigation';

import { ACCOUNT_WARNINGS, ATTENTION_WARNING_CODES } from './warnings';

interface AccountsNeedingAttentionCardProps {
  /** The provider's organization; every provider's accounts when omitted. */
  providerUuid?: string;
  /** The offering users list the card opens, filtered to the warnings. */
  state: string;
  params?: Record<string, string>;
}

const TABLE = 'marketplace-offering-users';

/**
 * How many offering users carry a warning that is a problem: of one
 * offering, of one provider, or of every provider when neither is given.
 * The dashboards and the offering's Users tab count the same way, so their
 * numbers agree. Members missing an account are not counted: only an
 * offering's own warnings know them.
 */
export const useAccountsNeedingAttention = ({
  providerUuid,
  offeringUuid,
}: {
  providerUuid?: string;
  offeringUuid?: string;
}) =>
  useQuery({
    queryKey: ['offering-users-needing-attention', providerUuid, offeringUuid],
    queryFn: () =>
      marketplaceOfferingUsersCount({
        query: {
          provider_uuid: providerUuid,
          offering_uuid: offeringUuid ? [offeringUuid] : undefined,
          warning: ATTENTION_WARNING_CODES,
        },
      }).then(fetchResultCount),
    staleTime: SHORT_STALE_TIME,
    retry: false,
  }).data;

/**
 * A dashboard alert, like the other prompts that ask for action there, for
 * the offering users that need attention, opening the list filtered to them.
 * Nothing is shown when the count is zero.
 */
export const AccountsNeedingAttentionCard: FC<
  AccountsNeedingAttentionCardProps
> = ({ providerUuid, state, params }) => {
  const goToFiltered = useFilteredNavigation();
  const count = useAccountsNeedingAttention({ providerUuid });
  if (!count) {
    return null;
  }
  const open = () =>
    goToFiltered(
      state,
      TABLE,
      {
        warning: ATTENTION_WARNING_CODES.map((code) => ({
          value: code,
          label: ACCOUNT_WARNINGS[code].label(),
        })),
      },
      params,
    );
  return (
    <AlertItem
      variant="warning"
      type="floating"
      className="mb-5"
      data-testid="accounts-needing-attention"
      title={
        count === 1
          ? translate('1 offering account needs attention')
          : translate('{count} offering accounts need attention', { count })
      }
      body={translate(
        'Accounts failed, are stuck or are missing details, so their members may not get access.',
      )}
      actions={
        <BaseButton
          variant="text-primary"
          label={translate('View accounts')}
          onClick={open}
        />
      }
    />
  );
};
