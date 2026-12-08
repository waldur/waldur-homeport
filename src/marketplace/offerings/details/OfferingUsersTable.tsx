import { useQueryClient } from '@tanstack/react-query';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { FunctionComponent, useCallback, useMemo, useState } from 'react';
import type { WarningsEnum } from 'waldur-js-client';

import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { CreateOfferingUserButton } from '@/marketplace/offerings/details/CreateOfferingUserButton';
import { TosReportingButton } from '@/marketplace/offerings/update/tos/TosReportingButton';
import { useAccountsNeedingAttention } from '@/marketplace/service-providers/offering-users/AccountsNeedingAttentionCard';
import { ProviderOfferingUsersList } from '@/marketplace/service-providers/offering-users/ProviderOfferingUsersList';
import { TableExportButton } from '@/table/TableExportButton';
import type { TableTab } from '@/table/types';

import { MissingOfferingUsersTable } from './MissingOfferingUsersTable';
import { OfferingUserWarningsBanner } from './OfferingUserWarningsBanner';
import {
  offeringUserWarningsQueryKey,
  useOfferingUserWarnings,
} from './useOfferingUserWarnings';

type View = 'accounts' | 'missing';

/**
 * Users tab of the offering page. The accounts and the members missing one
 * are tabs of one panel, selected by `?users_tab=`; the route declares it
 * dynamic, so switching re-renders only this tab, like the Team tab's
 * `team_tab`.
 */
export const OfferingUsersTable: FunctionComponent<{ offering }> = ({
  offering,
}) => {
  const router = useRouter();
  const { params } = useCurrentStateAndParams();
  const provider = useMemo(
    () => ({
      customer_uuid: offering.customer_uuid,
    }),
    [offering.customer_uuid],
  );
  const { data: warnings } = useOfferingUserWarnings(offering.uuid);
  const attentionAccounts = useAccountsNeedingAttention({
    offeringUuid: offering.uuid,
  });
  // A fixed account changes the banner, the Missing tab and the dashboards'
  // counts: load them again whenever the accounts table does.
  const queryClient = useQueryClient();
  const refreshWarnings = useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: offeringUserWarningsQueryKey(offering.uuid),
    });
    queryClient.invalidateQueries({
      queryKey: ['offering-users-needing-attention'],
    });
  }, [queryClient, offering.uuid]);
  const missing = useMemo(
    () => warnings?.missing_accounts || [],
    [warnings?.missing_accounts],
  );

  // The Missing tab only exists while somebody is missing.
  const view: View =
    params.users_tab === 'missing' && missing.length ? 'missing' : 'accounts';
  const setView = useCallback(
    (next: View) => router.stateService.go('.', { users_tab: next }),
    [router],
  );

  const [selected, setSelected] = useState<WarningsEnum[]>([]);
  const toggleWarning = useCallback(
    (code: WarningsEnum) => {
      setView('accounts');
      setSelected((current) =>
        current.includes(code)
          ? current.filter((item) => item !== code)
          : [...current, code],
      );
    },
    [setView],
  );
  const showMissing = useCallback(() => setView('missing'), [setView]);

  const tabs = useMemo<TableTab[] | undefined>(
    () =>
      missing.length
        ? [
            {
              key: 'accounts',
              title: translate('Accounts'),
              params: { users_tab: 'accounts' },
              // Landing on ?tab=users carries no users_tab.
              default: true,
            },
            {
              key: 'missing',
              title: translate('Missing'),
              count: missing.length,
              // Red only while someone is missing for a reason the provider
              // can act on, not just waiting to accept the terms.
              countVariant: missing.some((row) => row.kind === 'missing')
                ? 'danger'
                : 'neutral',
              params: { users_tab: 'missing' },
            },
          ]
        : undefined,
    [missing],
  );

  return (
    <>
      <OfferingUserWarningsBanner
        data={warnings}
        attentionAccounts={attentionAccounts || 0}
        providerUuid={offering.customer_uuid}
        selected={selected}
        onToggle={toggleWarning}
        onShowMissing={showMissing}
      />
      {view === 'missing' ? (
        <MissingOfferingUsersTable
          offeringUuid={offering.uuid}
          rows={missing}
          tabs={tabs}
        />
      ) : (
        <ProviderOfferingUsersList
          provider={provider}
          offering={offering}
          warning={selected}
          tabs={tabs}
          onRefetch={refreshWarnings}
          tableActions={(tableProps) => (
            <>
              {isFeatureVisible(MarketplaceFeatures.display_user_tos) && (
                <TosReportingButton offeringUuid={offering.uuid} />
              )}
              <TableExportButton {...tableProps} />
              <CreateOfferingUserButton
                offering={offering}
                onSuccess={tableProps.fetch}
              />
            </>
          )}
        />
      )}
    </>
  );
};
