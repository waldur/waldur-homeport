import { ChecksIcon } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  MyNotification,
  myNotificationsList,
  myNotificationsMarkAllSeen,
  myNotificationsMarkSeen,
  myNotificationsVisit,
  NotificationDeliveryStatusEnum,
} from 'waldur-js-client';

import { MY_NOTIFICATIONS_SUMMARY_KEY } from 'waldur-shell';
import { BadgeVariant, BaseButton } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';
import { ActionItem } from '@/resource/actions/ActionItem';
import { router } from '@/router';
import { useNotify } from '@/store/notify';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import {
  MyNotificationSectionOptions,
  MyNotificationsFilter,
  MyNotificationsFilterFormId,
  NotificationDeliveryStatusOptions,
  selectMyNotificationsFilter,
} from '@/table/generated/MyNotificationsFilter';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';

import { MailBody } from './MailBody';
import { getScopeLink } from './scopeLinks';

const STATUS_VARIANT: Record<NotificationDeliveryStatusEnum, BadgeVariant> = {
  sent: 'success',
  failed: 'danger',
  disabled: 'neutral',
  opted_out: 'neutral',
};

const getStatusLabel = (status: NotificationDeliveryStatusEnum) =>
  NotificationDeliveryStatusOptions.find((option) => option.value === status)
    ?.label ?? translate('Not sent');

// The section is the part of the key before the dot.
const getKindLabel = (key: string) =>
  MyNotificationSectionOptions.find(
    (option) => option.value === key.split('.')[0],
  )?.label ?? translate('Other');

const SeenContext = createContext<(row: MyNotification) => void>(null);

// Mounted when a row opens: reading it marks it seen.
const NotificationBody = ({ row }: { row: MyNotification }) => {
  const open = useContext(SeenContext);
  useEffect(() => open(row), [row.uuid]);
  return (
    <ExpandableContainer>
      <MailBody html={row.body_html} text={row.body_text} />
    </ExpandableContainer>
  );
};

/** What Waldur notified the signed-in user about, newest first. */
export const MyNotificationsList = () => {
  const queryClient = useQueryClient();
  const { showSuccess, showErrorResponse } = useNotify();
  // Opened rows read as seen at once, without refetching the page.
  const [seen, setSeen] = useState<Set<string>>(() => new Set());

  const values = useFilterValues(MyNotificationsFilterFormId);
  const filter = useMemo(() => selectMyNotificationsFilter(values), [values]);
  const tableProps = useTable({
    table: 'MyNotifications',
    fetchData: createFetcher(myNotificationsList),
    filter,
  });

  const invalidateSummary = () =>
    queryClient.invalidateQueries({ queryKey: MY_NOTIFICATIONS_SUMMARY_KEY });

  // Opening the page moves the last-visit mark; rows stay unread.
  useEffect(() => {
    myNotificationsVisit().then(invalidateSummary, () => undefined);
  }, []);

  const markSeen = useMutation({
    mutationFn: (uuid: string) =>
      myNotificationsMarkSeen({ path: { uuid }, throwOnError: true }),
    onSuccess: invalidateSummary,
    // The row reads as unread again, so it can be opened again.
    onError: (_, uuid) =>
      setSeen((prev) => {
        const next = new Set(prev);
        next.delete(uuid);
        return next;
      }),
  });

  const markAllSeen = useMutation({
    mutationFn: () => myNotificationsMarkAllSeen({ throwOnError: true }),
    onSuccess: () => {
      setSeen(new Set());
      tableProps.fetch();
      invalidateSummary();
      showSuccess(translate('All notifications are marked as read.'));
    },
    onError: (error) =>
      showErrorResponse(
        error,
        translate('Unable to mark notifications as read.'),
      ),
  });

  const isSeen = (row: MyNotification) =>
    Boolean(row.seen_at) || seen.has(row.uuid);

  const open = (row: MyNotification) => {
    if (!isSeen(row)) {
      setSeen((prev) => new Set(prev).add(row.uuid));
      markSeen.mutate(row.uuid);
    }
  };

  const columns: Column<MyNotification>[] = [
    {
      title: translate('Subject'),
      render: ({ row }) => row.subject,
    },
    {
      title: translate('Status'),
      render: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <StateIndicator
            variant={isSeen(row) ? 'neutral' : 'warning'}
            label={isSeen(row) ? translate('Read') : translate('Unread')}
            tone="outline"
            shape="pill"
          />
          {row.matched_by_address ? (
            <StateIndicator
              variant="blue"
              label={translate('Address match')}
              tooltip={translate(
                'Sent to your email address before it was recorded for your account.',
              )}
              tone="outline"
              shape="pill"
            />
          ) : null}
        </div>
      ),
    },
    {
      title: translate('Kind'),
      render: ({ row }) => getKindLabel(row.notification_key),
    },
    {
      title: translate('Delivery'),
      render: ({ row }) => (
        <StateIndicator
          variant={STATUS_VARIANT[row.status] ?? 'neutral'}
          label={getStatusLabel(row.status)}
          tone="outline"
          shape="pill"
        />
      ),
    },
    {
      title: translate('Received'),
      render: ({ row }) => formatDateTime(row.created),
    },
  ];

  return (
    <SeenContext.Provider value={open}>
      <Table<MyNotification>
        {...tableProps}
        columns={columns}
        verboseName={translate('notifications')}
        title={translate('Notifications')}
        filters={<MyNotificationsFilter />}
        formId={MyNotificationsFilterFormId}
        expandableRow={NotificationBody}
        rowActions={({ row }) => {
          const link = getScopeLink(row);
          return link ? (
            <ActionsDropdown row={row} refetch={tableProps.fetch}>
              <ActionItem
                title={link.label}
                iconNode={link.icon}
                action={() => router.stateService.go(link.state, link.params)}
              />
            </ActionsDropdown>
          ) : null;
        }}
        emptyMessage={translate(
          'Emails Waldur sends you, such as order results, invoices and review assignments, show up here.',
        )}
        tableActions={
          <BaseButton
            variant="tertiary"
            size="lg"
            iconNode={<ChecksIcon weight="bold" />}
            label={translate('Mark all as read')}
            onClick={() => markAllSeen.mutate()}
            pending={markAllSeen.isPending}
          />
        }
      />
    </SeenContext.Provider>
  );
};
