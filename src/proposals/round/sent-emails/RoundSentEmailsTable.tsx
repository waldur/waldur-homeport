import { DownloadSimpleIcon, EnvelopeOpenIcon } from '@phosphor-icons/react';
import { FC, useCallback, useMemo } from 'react';
import { callRoundsSentEmailsList, RoundSentMail } from 'waldur-js-client';

import { Menu } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { StateIndicator } from '@/core/StateIndicator';
import { downloadFile } from '@/form/upload/FileDownloader';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { ExportFileFormat } from '@/proposals/manage/panelExportUrl';
import {
  audienceLabel,
  mailLabel,
} from '@/proposals/workflow-description/mail/labels';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useNotify } from '@/store/notify';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import {
  CallRoundsSentEmailsFilter,
  selectCallRoundsSentEmailsFilter,
} from '@/table/generated/CallRoundsSentEmailsFilter';
import Table from '@/table/Table';
import { TableRefreshButton } from '@/table/TableRefreshButton';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  deliveryStatus,
  sentEmailsExportUrl,
  sentEmailTriggerOptions,
} from './sentEmails';

const WorkflowMailDialog = lazyComponent(() =>
  import('@/proposals/workflow-description/diagram/WorkflowMailDialog').then(
    (m) => ({ default: m.WorkflowMailDialog }),
  ),
);

interface RoundSentEmailsTableProps {
  round: { uuid: string; slug?: string };
}

const RowActions: FC<{ row: RoundSentMail }> = ({ row }) => {
  const { openDialog } = useModal();
  return (
    <ActionsDropdown row={row}>
      <ActionItem
        title={translate('View mail')}
        iconNode={<EnvelopeOpenIcon weight="bold" />}
        disabled={!row.email_log_uuid}
        tooltip={
          row.email_log_uuid
            ? undefined
            : row.status === 'sent'
              ? translate('The text of this mail was not kept.')
              : translate('It was not sent, so no text was kept.')
        }
        action={() =>
          openDialog(WorkflowMailDialog, {
            resolve: {
              proposalUuid: row.proposal_uuid,
              emailLogUuids: [row.email_log_uuid],
              title: translate('{mail}: as sent', { mail: mailLabel(row) }),
            },
            size: 'lg',
          })
        }
      />
    </ActionsDropdown>
  );
};

const ExportMenu: FC<{ onExport(fileFormat: ExportFileFormat): void }> = ({
  onExport,
}) => (
  <Menu>
    <Menu.TriggerButton variant="tertiary" size="sm">
      <DownloadSimpleIcon weight="bold" />
      {translate('Export')}
    </Menu.TriggerButton>
    <Menu.Content look="actions" side="bottom">
      <Menu.Item onSelect={() => onExport('xlsx')}>
        {translate('Excel')}
      </Menu.Item>
      <Menu.Item onSelect={() => onExport('csv')}>{translate('CSV')}</Menu.Item>
    </Menu.Content>
  </Menu>
);

/**
 * The workflow mail sent for the round's proposals, a row per recipient:
 * whom each mail went to and whether the mail server took it. For the call's
 * managers, to check who was told the results. The server writes the export,
 * of every row the filters leave and not of the page on show alone.
 */
export const RoundSentEmailsTable: FC<RoundSentEmailsTableProps> = ({
  round,
}) => {
  const { showErrorResponse } = useNotify();
  const table = `RoundSentEmails-${round.uuid}`;
  const values = useFilterValues(table);
  const filter = useMemo(
    () => selectCallRoundsSentEmailsFilter(values),
    [values],
  );
  const triggerOptions = useMemo(() => sentEmailTriggerOptions(), []);
  const tableProps = useTable<RoundSentMail>({
    table,
    filter,
    fetchData: createFetcher(callRoundsSentEmailsList, {
      path: { uuid: round.uuid },
    }),
    // A role may configure the call without reading its rounds here: the
    // table says so in place of the whole page.
    meta: { handlesErrorStatuses: [404] },
  });

  const download = useCallback(
    async (fileFormat: ExportFileFormat) => {
      try {
        await downloadFile(
          sentEmailsExportUrl(round.uuid, fileFormat, filter),
          `${round.slug || round.uuid}-sent-emails.${fileFormat}`,
        );
      } catch (error) {
        showErrorResponse(error, translate('Unable to download the export.'));
      }
    },
    [round.uuid, round.slug, filter, showErrorResponse],
  );

  return (
    <Table<RoundSentMail>
      {...tableProps}
      id={`round-sent-emails-${round.uuid}`}
      title={translate('Sent emails')}
      // Under a Sent emails tab the title would repeat it.
      hideTitle
      headerClassName="min-h-[40px] py-0"
      dropdownActionsSize="sm"
      verboseName={translate('sent emails')}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No mail is listed for the proposals of this round. Mail sent before this list existed is shown on its proposal only.',
      )}
      showPageSizeSelector
      filters={
        <CallRoundsSentEmailsFilter
          roundUuid={round.uuid}
          triggerOptions={triggerOptions}
        />
      }
      tableActions={
        <>
          {/* The toolbar has its own only beside a title or a search. Mail
              goes out after the action it reports, so the list is re-read. */}
          <TableRefreshButton
            fetch={tableProps.fetch}
            loading={tableProps.loading}
            size="sm"
          />
          <ExportMenu onExport={download} />
        </>
      }
      rowActions={RowActions}
      // Every column can be hidden. The endpoint ignores the `field` its keys
      // add, so they only drive the column menu.
      hasOptionalColumns
      columns={[
        {
          id: 'sent_at',
          keys: ['sent_at'],
          title: translate('Sent'),
          render: ({ row }) => <>{formatDateTime(row.sent_at)}</>,
          width: '12%',
        },
        {
          id: 'proposal',
          keys: ['proposal_name', 'proposal_uuid'],
          title: translate('Proposal'),
          render: ({ row }) => <>{row.proposal_name}</>,
          filter: 'proposal',
          inlineFilter: (row) => ({
            name: row.proposal_name,
            uuid: row.proposal_uuid,
          }),
          width: '16%',
        },
        {
          id: 'mail',
          keys: ['template', 'trigger'],
          title: translate('Mail'),
          render: ({ row }) => <>{mailLabel(row)}</>,
          filter: 'trigger',
          inlineFilter: (row) =>
            triggerOptions.filter((option) => option.value === row.trigger),
          width: '14%',
        },
        {
          id: 'step',
          keys: ['step_name'],
          title: translate('Step'),
          render: ({ row }) => <>{renderFieldOrDash(row.step_name)}</>,
          width: '12%',
        },
        {
          id: 'recipient',
          keys: ['user_full_name', 'email'],
          title: translate('Recipient'),
          render: ({ row }) => (
            <div className="flex flex-col">
              <span className="truncate">
                {row.user_full_name || renderFieldOrDash(row.email)}
              </span>
              {row.user_full_name && row.email ? (
                <span className="truncate text-quaternary">{row.email}</span>
              ) : null}
            </div>
          ),
          width: '17%',
        },
        {
          id: 'audience',
          keys: ['audience'],
          title: translate('Audience'),
          render: ({ row }) => (
            <>
              {row.audience
                ? audienceLabel(row.audience)
                : renderFieldOrDash(null)}
            </>
          ),
          width: '11%',
        },
        {
          id: 'status',
          keys: ['status'],
          title: translate('Status'),
          render: ({ row }) => {
            const status = deliveryStatus(row.status);
            return (
              <StateIndicator
                label={status.label}
                tooltip={status.hint}
                variant={status.variant}
                tone="outline"
                shape="pill"
                size="sm"
              />
            );
          },
          width: '12%',
          ellipsis: false,
        },
      ]}
    />
  );
};
