import { useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalRequestedOfferingsList,
  RequestedOfferingStates,
} from 'waldur-js-client';
import { Page, PageHeader } from 'waldur-layout';
import { Table, useStableColumns, useTable } from 'waldur-table';

import { getRequestColumns } from '../columns';
import { PAGE_TITLES, TableTabs } from '../components';
import { Provider } from '../providers';
import { RequestActions } from '../RequestActions';
import { pageHref, useRoute } from '../router';

const FILTERS: Record<string, RequestedOfferingStates[] | undefined> = {
  waiting: ['requested'],
  accepted: ['accepted'],
  declined: ['canceled'],
  all: undefined,
};

const fetchRequests = createFetcher(proposalRequestedOfferingsList);

/** Every call that asked for one of the provider's offerings. */
export const RequestsPage = ({ provider }: { provider?: Provider }) => {
  const { params } = useRoute();
  const filter = params.get('state') ?? 'waiting';
  const providerUuid = provider?.uuid;
  const tableFilter = useMemo(
    () => ({
      ...(providerUuid ? { provider_uuid: providerUuid } : {}),
      ...(FILTERS[filter] ? { state: FILTERS[filter] } : {}),
      // Newest first, until a column header is clicked.
      o: '-created',
    }),
    [providerUuid, filter],
  );
  const tableProps = useTable({
    // One table per state, so each keeps its own page.
    table: `provider-calls-requests-${filter}`,
    fetchData: fetchRequests,
    filter: tableFilter,
  });
  const columns = useStableColumns(getRequestColumns());

  return (
    <Page>
      <PageHeader
        title={PAGE_TITLES.requests()}
        description={translate(
          'Calls ask to offer your offerings to their applicants. Accepting commits the offering to the amounts the call allows per proposal.',
        )}
      />
      <Table
        {...tableProps}
        columns={columns}
        rowActions={RequestActions}
        // The page header names the list.
        hasActionBar={false}
        nav={
          <TableTabs
            active={filter}
            tabs={[
              { key: 'waiting', title: translate('Waiting for you') },
              { key: 'accepted', title: translate('Accepted') },
              { key: 'declined', title: translate('Declined') },
              { key: 'all', title: translate('All') },
            ].map((tab) => ({
              ...tab,
              href: pageHref('requests', { state: tab.key }),
            }))}
          />
        }
        emptyMessage={
          filter === 'waiting'
            ? translate('No call is waiting for an answer.')
            : translate('No call invitations here.')
        }
      />
    </Page>
  );
};
