import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { QueryTable, RowsQuery, withRows } from 'waldur-table';
import { BaseButton, StatCardBadge, StatCardGrid } from 'waldur-ui';

import { getRequestColumns, getSlotColumns, getTaskColumns } from '../columns';
import { PAGE_TITLES, ProvidersFailedAlert } from '../components';
import { DASH } from '../format';
import { Provider } from '../providers';
import {
  useAwardOrders,
  useRequestedOfferings,
  useTasks,
  useTaskSummary,
  useTeamSlots,
} from '../queries';
import { RequestActions } from '../RequestActions';
import { navigate, pageHref } from '../router';

import { AwardRowActions, getAwardColumns } from './AwardsPage';

const SHOWN = 5;

/**
 * The way from a preview to its full list: "View all" at the right of the
 * card's header, as the portal's widgets have it, once there is more than
 * the preview shows.
 */
const viewAll = (total: number, href: string) =>
  total > SHOWN ? (
    <BaseButton
      variant="text-primary"
      size="sm"
      className="py-0"
      label={translate('View all')}
      onClick={() => navigate(href)}
    />
  ) : undefined;

/**
 * What needs the user now, for the selected provider: their own tasks, the
 * calls waiting for an answer, and the team's open slots soonest due. An
 * owner who does not assess sees no tasks of their own, but still sees the
 * requests and the team's slots, which is their oversight. Both owners and
 * offering managers approve the orders awards place on their offerings.
 */
export const InboxPage = ({
  provider,
  onProvidersRetry,
}: {
  provider?: Provider;
  /** Set when the providers failed to load: shows a warning with a retry. */
  onProvidersRetry?: () => void;
}) => {
  const providerUuid = provider?.uuid;
  const summary = useTaskSummary(providerUuid);
  const tasks = useTasks(providerUuid);
  const waiting = useRequestedOfferings(providerUuid, ['requested']);
  const slots = useTeamSlots(providerUuid);
  const awards = useAwardOrders(providerUuid, ['pending-provider']);

  const overdueSlots = (slots.data ?? []).filter((slot) => slot.overdue);
  const isTeam = !provider || provider.isOfferingManager;

  const top = <T,>(query: RowsQuery<T>) =>
    withRows(query, query.data?.slice(0, SHOWN));

  return (
    <Page>
      <PageHeader
        title={PAGE_TITLES.inbox()}
        description={
          provider
            ? translate('What needs you in calls for {provider}.', {
                provider: provider.name,
              })
            : translate('What needs you in calls.')
        }
      />
      {onProvidersRetry ? (
        <ProvidersFailedAlert onRetry={onProvidersRetry} />
      ) : null}

      {/* Drawn once everything is in, so no table grows under the user as
          its rows arrive. Each table still shows its own error. */}
      <QueryState
        query={{
          isLoading: [summary, tasks, waiting, slots, awards].some(
            (query) => query.isLoading,
          ),
          isError: false,
          refetch: () => undefined,
        }}
        errorTitle=""
      >
        <>
          <StatCardGrid
            spaceless
            stats={[
              {
                label: translate('My open tasks'),
                value: summary.data?.total ?? DASH,
                footer: summary.data
                  ? translate('{count} due within {days} days', {
                      count: summary.data.due_soon,
                      days: summary.data.due_soon_days,
                    })
                  : undefined,
              },
              {
                label: translate('Overdue tasks'),
                value: summary.data?.overdue ?? DASH,
              },
              {
                label: translate('Invitations to answer'),
                value: waiting.data?.length ?? DASH,
                link: provider
                  ? { to: pageHref('requests'), label: translate('Answer') }
                  : undefined,
              },
              {
                label: translate('Open team slots'),
                value: slots.data?.length ?? DASH,
                badge: overdueSlots.length ? (
                  <StatCardBadge variant="danger">
                    {translate('{count} overdue', {
                      count: overdueSlots.length,
                    })}
                  </StatCardBadge>
                ) : undefined,
                footer:
                  slots.data && !overdueSlots.length
                    ? translate('{count} overdue', { count: 0 })
                    : undefined,
                link: { to: pageHref('team'), label: translate('View all') },
              },
              {
                label: translate('Awards to provision'),
                value: awards.data?.length ?? DASH,
                link: { to: pageHref('awards'), label: translate('Review') },
              },
            ]}
          />

          {isTeam ? (
            <QueryTable
              table="provider-calls-inbox-tasks"
              hasPagination={false}
              minHeight="auto"
              title={translate('My tasks')}
              query={top(tasks)}
              columns={getTaskColumns()}
              rowKey="key"
              emptyMessage={translate('Nothing is waiting for you.')}
              tableActions={viewAll(
                tasks.data?.length ?? 0,
                pageHref('team', { tab: 'mine' }),
              )}
            />
          ) : null}

          <QueryTable
            table="provider-calls-inbox-requests"
            hasPagination={false}
            minHeight="auto"
            title={translate('Calls waiting for your answer')}
            query={top(waiting)}
            columns={getRequestColumns()}
            rowActions={RequestActions}
            emptyMessage={translate('No call is waiting for an answer.')}
            tableActions={viewAll(
              waiting.data?.length ?? 0,
              pageHref('requests'),
            )}
          />

          <QueryTable
            table="provider-calls-inbox-awards"
            hasPagination={false}
            minHeight="auto"
            title={translate('Awards waiting for your approval')}
            query={top(awards)}
            columns={getAwardColumns(providerUuid)}
            rowActions={AwardRowActions}
            emptyMessage={translate('No award is waiting for your approval.')}
            tableActions={viewAll(awards.data?.length ?? 0, pageHref('awards'))}
          />

          <QueryTable
            table="provider-calls-inbox-slots"
            hasPagination={false}
            minHeight="auto"
            title={translate('Team slots due soonest')}
            query={top(slots)}
            columns={getSlotColumns()}
            emptyMessage={translate('Your team has no open assessments.')}
            tableActions={viewAll(slots.data?.length ?? 0, pageHref('team'))}
          />
        </>
      </QueryState>
    </Page>
  );
};
