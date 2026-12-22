import { FileHtmlIcon, LinkIcon } from '@phosphor-icons/react';
import { DateTime } from 'luxon';
import { FC, useMemo, useState } from 'react';
import {
  formatDate,
  formatDateTime,
  formatJsxTemplate,
  translate,
} from 'waldur-i18n-runtime';
import {
  DrStatusLink,
  DrStatusLinkCreated,
  InfosystemEnvironment,
  infosystemDrStatusLinksCreate,
  infosystemDrStatusLinksList,
  infosystemDrStatusLinksRevoke,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import {
  ActionsDropdown,
  Column,
  createFetcher,
  renderFieldOrDash,
  Table,
  useTable,
} from 'waldur-table';
import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CloseDialogButton,
  Code,
  CopyButton,
  DatePicker,
  FormField,
  FormLabel,
  FormText,
  Input,
  ModalDialog,
} from 'waldur-ui';

import { RemovalActionItem } from '../parts';

import { openValidationReport } from './validation';

const toDate = (iso: string) => DateTime.fromISO(iso).toJSDate();
const toIso = (date: Date | null) =>
  date ? DateTime.fromJSDate(date).toISODate() : null;

const RevokeLinkAction: FC<{ row: DrStatusLink; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const revoke = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemDrStatusLinksRevoke({ path: { uuid: row.uuid } }),
    successMessage: translate('The status link has been revoked.'),
    errorMessage: translate('Unable to revoke the status link.'),
    refetch,
    closeModal: false,
    confirmation: {
      title: translate('Revoke status link'),
      body: translate(
        'Revoke the link {note}? Whoever holds it can no longer see the status.',
        { note: <b>{row.note || formatDateTime(row.created)}</b> },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Revoke')}
      action={() => revoke.mutate()}
      disabled={revoke.isPending}
    />
  );
};

const getLinkColumns = (): Column<DrStatusLink>[] => [
  {
    title: translate('Note'),
    render: ({ row }) => renderFieldOrDash(row.note),
  },
  {
    title: translate('Created by'),
    render: ({ row }) => (
      <span className="flex flex-col">
        {renderFieldOrDash(row.created_by_name)}
        <span className="text-xs text-tertiary">
          {formatDateTime(row.created)}
        </span>
      </span>
    ),
  },
  {
    title: translate('Expires'),
    render: ({ row }) => <>{formatDateTime(row.expires_at)}</>,
  },
  {
    title: translate('State'),
    render: ({ row }) =>
      row.revoked_at ? (
        <Badge variant="neutral">
          {translate('Revoked {when}', {
            when: formatDateTime(row.revoked_at),
          })}
        </Badge>
      ) : row.is_active ? (
        <Badge variant="success">{translate('Active')}</Badge>
      ) : (
        <Badge variant="neutral">{translate('Expired')}</Badge>
      ),
  },
];

/** The public link of a new status link: shown this once, then never. */
const CreatedLink: FC<{ link: DrStatusLinkCreated }> = ({ link }) => (
  <Card bordered className="gap-3 p-4" data-testid="dr-created-link">
    <AlertItem
      variant="warning"
      title={translate(
        'Copy the link now: it will not be shown again. Anyone who has it sees the DR status of this infosystem until it expires or is revoked.',
      )}
    />
    <span className="flex items-center gap-2">
      <Code className="text-xs break-all">{link.public_url}</Code>
      <CopyButton
        value={link.public_url}
        name={translate('Status link')}
        iconOnly
        label={translate('Copy link')}
        copiedLabel={translate('Copied')}
      />
    </span>
  </Card>
);

const NewLinkForm: FC<{
  infosystem: InfosystemEnvironment;
  onCreated(link: DrStatusLinkCreated): void;
  onCancel(): void;
}> = ({ infosystem, onCreated, onCancel }) => {
  const [note, setNote] = useState('');
  const [expires, setExpires] = useState<Date | null>(
    DateTime.now().plus({ days: 30 }).toJSDate(),
  );
  const create = useManagedMutation<DrStatusLinkCreated, unknown, void>({
    mutationFn: () =>
      infosystemDrStatusLinksCreate({
        body: {
          environment: infosystem.uuid,
          note,
          expires_at: DateTime.fromJSDate(expires).endOf('day').toISO(),
        },
      }).then((response) => response.data),
    successMessage: translate('The status link has been created.'),
    errorMessage: translate('Unable to create the status link.'),
    closeModal: false,
    onSuccess: onCreated,
  });
  return (
    <Card bordered className="gap-4 p-4" data-testid="dr-new-link">
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <FormField controlId="dr-link-note">
          <FormLabel>{translate('Note')}</FormLabel>
          <Input
            id="dr-link-note"
            value={note}
            placeholder={translate('e.g. For the auditor')}
            onChange={(event) => setNote(event.target.value)}
          />
          <FormText>{translate('Says who the link is for.')}</FormText>
        </FormField>
        <FormField controlId="dr-link-expires">
          <FormLabel>{translate('Expires on')}</FormLabel>
          <DatePicker
            value={expires}
            onChange={setExpires}
            minDate={DateTime.now().toISODate()}
          />
        </FormField>
      </div>
      <div className="flex justify-end gap-2">
        <BaseButton
          variant="tertiary"
          label={translate('Cancel')}
          onClick={onCancel}
        />
        <BaseButton
          variant="primary"
          label={translate('Create link')}
          pending={create.isPending}
          disabled={!expires}
          disabledReason={translate('Choose when the link expires.')}
          onClick={() => create.mutate()}
        />
      </div>
    </Card>
  );
};

/**
 * The read-only links to the infosystem's DR status, for someone without
 * an account: who made each, when it expires, and revoking one. A new
 * link's public URL is shown once, when it is created.
 */
export const StatusLinksDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment };
}> = ({ resolve: { infosystem } }) => {
  const filter = useMemo(
    () => ({ environment_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemDrStatusLinks-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemDrStatusLinksList),
    filter,
  });
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<DrStatusLinkCreated>();
  const columns = useMemo(getLinkColumns, []);
  return (
    <ModalDialog
      title={translate('Share DR status')}
      subtitle={translate(
        'Read-only links to the protection and validation status, for someone without an account.',
      )}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <div className="flex flex-col gap-4">
        {created && <CreatedLink link={created} />}
        {adding && (
          <NewLinkForm
            infosystem={infosystem}
            onCreated={(link) => {
              setCreated(link);
              setAdding(false);
              tableProps.fetch(true);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
        <Table<DrStatusLink>
          {...tableProps}
          columns={columns}
          hideTitle
          // A dialog table's toolbar, as in the Feature rules dialog.
          headerClassName="min-h-[40px] py-0"
          minHeight="auto"
          // One frame: the card holds the toolbar and the rows, so the
          // border a dialog draws round a table's rows is dropped.
          className="[&_[data-slot=table-responsive]]:rounded-none [&_[data-slot=table-responsive]]:border-0"
          verboseName={translate('status links')}
          placeholderHasRetry={false}
          emptyMessage={translate('No status link has been made yet.')}
          rowActions={({ row }) =>
            row.is_active ? (
              <ActionsDropdown row={row} refetch={() => tableProps.fetch(true)}>
                <RevokeLinkAction
                  row={row}
                  refetch={() => tableProps.fetch(true)}
                />
              </ActionsDropdown>
            ) : null
          }
          tableActions={
            adding ? null : (
              <BaseButton
                variant="primary"
                size="sm"
                label={translate('New link')}
                iconNode={<LinkIcon weight="bold" />}
                onClick={() => {
                  setCreated(undefined);
                  setAdding(true);
                }}
              />
            )
          }
        />
      </div>
    </ModalDialog>
  );
};

/**
 * The signed validation report of a period, by default the last twelve
 * months: opened in a new tab, or downloaded as HTML.
 */
export const ValidationReportDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment };
}> = ({ resolve: { infosystem } }) => {
  const { showErrorResponse } = useNotify();
  const [from, setFrom] = useState<string>(
    DateTime.now().minus({ months: 12 }).toISODate(),
  );
  const [to, setTo] = useState<string>(DateTime.now().toISODate());
  const [pending, setPending] = useState<'open' | 'download' | null>(null);
  const [html, setHtml] = useState<string>();
  const run = async (mode: 'open' | 'download') => {
    setPending(mode);
    try {
      const report = await openValidationReport(infosystem, { from, to }, mode);
      if (report !== undefined) setHtml(report);
    } catch (error) {
      showErrorResponse(error, translate('Unable to make the report.'));
    } finally {
      setPending(null);
    }
  };
  return (
    <ModalDialog
      title={translate('DR validation report')}
      subtitle={translate(
        'The signed validation runs of a period, as one page.',
      )}
      iconNode={<FileHtmlIcon weight="bold" />}
      footer={
        <>
          <CloseDialogButton />
          <BaseButton
            variant="secondary"
            label={translate('Download')}
            pending={pending === 'download'}
            disabled={pending === 'open'}
            disabledReason={translate('The report is being made.')}
            onClick={() => run('download')}
          />
          <BaseButton
            variant="primary"
            label={translate('Open')}
            pending={pending === 'open'}
            disabled={pending === 'download'}
            disabledReason={translate('The report is being made.')}
            onClick={() => run('open')}
          />
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <FormField controlId="dr-report-from">
          <FormLabel>{translate('From')}</FormLabel>
          <DatePicker
            value={toDate(from)}
            maxDate={to}
            onChange={(date) => date && setFrom(toIso(date))}
          />
        </FormField>
        <FormField controlId="dr-report-to">
          <FormLabel>{translate('To')}</FormLabel>
          <DatePicker
            value={toDate(to)}
            minDate={from}
            onChange={(date) => date && setTo(toIso(date))}
          />
        </FormField>
      </div>
      <FormText className="mt-2">
        {translate('From {from} to {to}.', {
          from: formatDate(from),
          to: formatDate(to),
        })}
      </FormText>
      {html !== undefined && (
        // An empty sandbox: the report's scripts, forms and links stay
        // inside the frame, away from the portal and its session. White in
        // both themes: the report is a printable page with its own colours.
        <iframe
          sandbox=""
          srcDoc={html}
          title={translate('DR validation report')}
          data-testid="dr-report-frame"
          className="mt-4 h-[70vh] w-full rounded-md border border-secondary bg-white dark:bg-white"
        />
      )}
    </ModalDialog>
  );
};
