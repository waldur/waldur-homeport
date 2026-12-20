import { useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import { proposalMyTasksList } from 'waldur-js-client';
import { Page, PageHeader } from 'waldur-layout';
import { QueryTable, Table, useStableColumns, useTable } from 'waldur-table';

import { getSlotColumns, getTaskColumns } from '../columns';
import { PAGE_TITLES, ProvidersFailedAlert, TableTabs } from '../components';
import { Provider } from '../providers';
import { useTeamSlots } from '../queries';
import { pageHref, useRoute } from '../router';

const fetchTasks = createFetcher(proposalMyTasksList);

/** What the backend has given the user to do, a page at a time. */
const TeamWorkTabs = ({ active }: { active: string }) => (
  <TableTabs
    active={active}
    tabs={[
      { key: 'team', title: translate('Team slots') },
      { key: 'mine', title: translate('My tasks') },
    ].map((tab) => ({ ...tab, href: pageHref('team', { tab: tab.key }) }))}
  />
);

const MyTasksTable = ({ providerUuid }: { providerUuid?: string }) => {
  const filter = useMemo(
    () => (providerUuid ? { provider_uuid: providerUuid } : {}),
    [providerUuid],
  );
  const tableProps = useTable({
    table: 'provider-calls-my-tasks',
    fetchData: fetchTasks,
    filter,
  });
  return (
    <Table
      {...tableProps}
      columns={useStableColumns(getTaskColumns())}
      rowKey="key"
      // The page header names the list.
      hasActionBar={false}
      nav={<TeamWorkTabs active="mine" />}
      emptyMessage={translate('Nothing is waiting for you.')}
    />
  );
};

/**
 * The offering team's assessments. "Mine" is what the backend has given the
 * user to do; "Team" is every open slot of the provider's accepted offerings,
 * whoever holds it, which is what an owner or a lead watches.
 *
 * Writing an assessment, and handing a slot on, stay on the portal's
 * proposal page for now: each row links there.
 */
export const TeamWorkPage = ({
  provider,
  onProvidersRetry,
}: {
  provider?: Provider;
  /** Set when the providers failed to load: shows a warning with a retry. */
  onProvidersRetry?: () => void;
}) => {
  const { params } = useRoute();
  const tab = params.get('tab') ?? 'team';
  const slots = useTeamSlots(provider?.uuid);

  return (
    <Page>
      <PageHeader
        title={PAGE_TITLES.team()}
        description={translate(
          'Assessments the calls hand to your offering teams, soonest due first.',
        )}
      />
      {onProvidersRetry ? (
        <ProvidersFailedAlert onRetry={onProvidersRetry} />
      ) : null}
      {tab === 'mine' ? (
        <MyTasksTable providerUuid={provider?.uuid} />
      ) : (
        <QueryTable
          table="provider-calls-team-slots"
          query={slots}
          columns={getSlotColumns()}
          nav={<TeamWorkTabs active="team" />}
          emptyMessage={translate('Your team has no open assessments.')}
        />
      )}
    </Page>
  );
};
