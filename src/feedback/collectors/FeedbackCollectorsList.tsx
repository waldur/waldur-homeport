import { FunctionComponent } from 'react';
import {
  FeedbackCollector,
  feedbackCollectorsDestroy,
  feedbackCollectorsList,
} from 'waldur-js-client';

import { tabTableProps } from '@/administration/tabTableProps';
import { CreateModalButton, EditModalButton } from '@/core/buttons';
import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column, TableWithPortal } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { formatRuleCount } from '../audience/rules';

const FeedbackCollectorWizard = lazyComponent(() =>
  import('./FeedbackCollectorWizard').then((module) => ({
    default: module.FeedbackCollectorWizard,
  })),
);

const CreateButton: FunctionComponent<{ refetch }> = ({ refetch }) => (
  <CreateModalButton
    dialog={FeedbackCollectorWizard}
    resolve={{ refetch }}
    size="lg"
  />
);

const EditButton: FunctionComponent<{ row; refetch }> = ({ row, refetch }) => (
  <EditModalButton
    dialog={FeedbackCollectorWizard}
    row={row}
    buildResolve={(collector) => ({ collector, refetch })}
    size="lg"
  />
);

const DeleteAction = ({ row, refetch }) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => feedbackCollectorsDestroy({ path: { uuid: row.uuid } }),
    refetch,
    successMessage: translate('Collector has been deleted.'),
    errorMessage: translate('Unable to delete collector.'),
    confirmation: {
      title: translate('Confirmation'),
      body: translate(
        'Delete the collector? Reports already sent through it are kept.',
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Remove')}
      action={mutate}
      disabled={isPending}
    />
  );
};

const renderStatus = ({ row }: { row: FeedbackCollector }) => {
  const now = Date.now();
  const scheduled =
    row.is_active && row.starts_at && new Date(row.starts_at).getTime() > now;
  const ended =
    row.is_active && row.ends_at && new Date(row.ends_at).getTime() <= now;
  const [variant, label] = !row.is_active
    ? (['neutral', translate('Inactive')] as const)
    : scheduled
      ? (['info', translate('Scheduled')] as const)
      : ended
        ? (['neutral', translate('Ended')] as const)
        : (['success', translate('Active')] as const);
  return (
    <StateIndicator
      variant={variant}
      label={label}
      tone="outline"
      shape="pill"
    />
  );
};

/** Who may send in-context feedback, and how; staff and support edit them. */
export const FeedbackCollectorsList: FunctionComponent<
  Partial<TableWithPortal>
> = ({ portal }) => {
  const tableProps = useTable({
    table: 'FeedbackCollectors',
    fetchData: createFetcher(feedbackCollectorsList),
    queryField: 'query',
  });
  const columns: Column<FeedbackCollector>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => row.name,
    },
    {
      title: translate('Audience'),
      render: ({ row }) => formatRuleCount(row.audience_rules?.length),
    },
    {
      title: translate('Priority'),
      render: ({ row }) => renderFieldOrDash(row.priority),
    },
    {
      title: translate('Starts at'),
      render: ({ row }) =>
        row.starts_at ? formatDateTime(row.starts_at) : renderFieldOrDash(null),
    },
    {
      title: translate('Ends at'),
      render: ({ row }) =>
        row.ends_at ? formatDateTime(row.ends_at) : renderFieldOrDash(null),
    },
    {
      title: translate('Status'),
      render: renderStatus,
    },
  ];

  return (
    <Table<FeedbackCollector>
      {...tableProps}
      {...tabTableProps(portal)}
      columns={columns}
      verboseName={translate('feedback collectors')}
      hasQuery
      tableActions={<CreateButton refetch={tableProps.fetch} />}
      placeholderActions={<CreateButton refetch={tableProps.fetch} />}
      emptyMessage={translate(
        'A collector decides who can send feedback from any page.',
      )}
      rowActions={({ row }) => (
        <ActionsDropdown
          row={row}
          refetch={tableProps.fetch}
          actions={[EditButton, DeleteAction]}
        />
      )}
    />
  );
};
