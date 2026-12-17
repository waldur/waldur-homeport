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
          />
          <ExportMenu onExport={download} />
        </>
      }
      rowActions={RowActions}
      columns={[
        {
          title: translate('Sent'),
          render: ({ row }) => <>{formatDateTime(row.sent_at)}</>,
          width: '19%',
          ellipsis: false,
        },
        {
          title: translate('Proposal'),
          render: ({ row }) => (
            <div className="flex flex-col">
              <span className="wrap-anywhere">{row.proposal_name}</span>
              <span className="text-quaternary text-xs wrap-anywhere">
                {row.proposal_slug}
              </span>
            </div>
          ),
          filter: 'proposal',
          inlineFilter: (row) => ({
            name: row.proposal_name,
            uuid: row.proposal_uuid,
          }),
          width: '22%',
          ellipsis: false,
        },
        {
          title: translate('Mail'),
          render: ({ row }) => (
            <div className="flex flex-col">
              <span>{mailLabel(row)}</span>
              {row.step_name ? (
                <span className="text-quaternary text-xs">{row.step_name}</span>
              ) : null}
            </div>
          ),
          filter: 'trigger',
          inlineFilter: (row) =>
            triggerOptions.filter((option) => option.value === row.trigger),
          width: '16%',
          ellipsis: false,
        },
        {
          title: translate('Recipient'),
          render: ({ row }) => (
            <div className="flex flex-col">
              {row.user_full_name ? <span>{row.user_full_name}</span> : null}
              <span className="wrap-anywhere">
                {renderFieldOrDash(row.email)}
              </span>
              {row.audience ? (
                <span className="text-quaternary text-xs">
                  {audienceLabel(row.audience)}
                </span>
              ) : null}
            </div>
          ),
          width: '31%',
          ellipsis: false,
        },
        {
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
