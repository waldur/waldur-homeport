import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowDescriptionAlwaysSent } from 'waldur-js-client';
import { Column, Table, TableProps, useRowsTable } from 'waldur-table';
import { Badge, LinkButton } from 'waldur-ui';

import {
  alwaysSentAudience,
  alwaysSentLabel,
  alwaysSentMails,
} from './alwaysSent';
import { CustomisedMark } from './CustomisedMark';
import { MailSwitches, MailSwitchesError } from './MailSwitches';
import { MailTarget, useMailTypes } from './queries';

type Row = WorkflowDescriptionAlwaysSent;

/** That the call, or template, described switches off mail of the row. */
const SwitchedOffMark: FC = () => (
  <Badge
    variant="neutral"
    size="sm"
    shape="pill"
    tone="outline"
    data-testid="mail-switched-off"
  >
    {translate('Switched off')}
  </Badge>
);

/** Whose wording the row's mail has. */
const WordingCell: FC<{ callUuid: string; row: Row }> = ({ callUuid, row }) => {
  const { data: mailTypes } = useMailTypes(callUuid);
  if (row.customised) return <CustomisedMark />;
  const isWorded =
    !mailTypes || mailTypes.some(({ key }) => row.mail_types.includes(key));
  return (
    <span className="text-quaternary">
      {isWorded ? translate('Default') : translate('Worded by the portal')}
    </span>
  );
};

/** The other rows sending a mail of this one's type: one switch for all. */
const sharedWith = (row: Row, mails: Row[]) =>
  mails
    .filter(
      (other) =>
        other.event !== row.event &&
        other.mail_types.some((key) => row.mail_types.includes(key)),
    )
    .map(({ event }) => alwaysSentLabel(event))
    .join(', ');

export interface AlwaysSentTableProps {
  mails: Row[];
  /** The call the mails are of; without one they are only described. */
  callUuid?: string;
  /** Whether the user may change what the call sends. */
  canEdit?: boolean;
  onOpen?(target: MailTarget, title: string): void;
  /** A column of whose wording each mail has, in place of a mark by its
   * name. */
  showWording?: boolean;
  /** What the page around the table adds, its Export for one. */
  tableProps?: Partial<TableProps<Row>>;
}

/**
 * The mail a call sends without a rule: each with its switch, its audience
 * and the way to its preview.
 */
export const AlwaysSentTable: FC<AlwaysSentTableProps> = ({
  mails,
  callUuid,
  canEdit = false,
  onOpen,
  showWording = false,
  tableProps: ownProps,
}) => {
  const tableProps = useRowsTable('WorkflowAlwaysSentMail', mails, mails);
  // One set of columns while the opener stays the same, so the button that
  // opened a dialog is still there to take the focus back.
  const columns = useMemo<Column<Row>[]>(
    () => [
      {
        title: translate('Mail'),
        rowHeader: true,
        // Five columns leave the longest names too little room for one line.
        ellipsis: !showWording,
        export: (row) =>
          [
            alwaysSentLabel(row.event),
            row.customised && `(${translate('Customized')})`,
            row.switched_off?.length > 0 && `(${translate('Switched off')})`,
          ]
            .filter(Boolean)
            .join(' '),
        render: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 text-primary">
            {alwaysSentLabel(row.event)}
            {row.customised && !showWording && <CustomisedMark />}
            {!callUuid && row.switched_off?.length > 0 && <SwitchedOffMark />}
          </span>
        ),
      },
      ...(callUuid
        ? [
            {
              id: 'sent',
              title: translate('Sent'),
              export: false as const,
              render: ({ row }: { row: Row }) => (
                <MailSwitches
                  callUuid={callUuid}
                  row={row}
                  rowName={alwaysSentLabel(row.event)}
                  sharedWith={sharedWith(row, mails)}
                  canEdit={canEdit}
                />
              ),
            },
          ]
        : []),
      {
        title: translate('Audience'),
        ellipsis: !showWording,
        export: alwaysSentAudience,
        render: ({ row }) =>
          showWording ? (
            <div className="min-w-55">{alwaysSentAudience(row)}</div>
          ) : (
            <>{alwaysSentAudience(row)}</>
          ),
      },
      ...(callUuid && showWording
        ? [
            {
              id: 'wording',
              title: translate('Wording'),
              // The export marks the call's own wording by the mail's name.
              export: false as const,
              render: ({ row }: { row: Row }) => (
                <WordingCell callUuid={callUuid} row={row} />
              ),
            },
          ]
        : []),
      ...(onOpen
        ? [
            {
              id: 'open',
              title:
                showWording && !canEdit
                  ? translate('Preview')
                  : translate('See or customize'),
              export: false as const,
              render: ({ row }: { row: Row }) => (
                <div className="flex flex-wrap gap-1 py-1">
                  {alwaysSentMails(row).map(({ key, label, title, target }) => (
                    <LinkButton key={key} onClick={() => onOpen(target, title)}>
                      {label}
                    </LinkButton>
                  ))}
                </div>
              ),
            },
          ]
        : []),
    ],
    [mails, callUuid, canEdit, onOpen, showWording],
  );
  return (
    <section data-testid="always-sent-mail">
      {callUuid && <MailSwitchesError callUuid={callUuid} />}
      <Table<Row>
        {...tableProps}
        showPageSizeSelector
        columns={columns}
        verboseName={translate('Mails')}
        hideTitle
        hasActionBar={false}
        cardBordered={false}
        bodyClassName="p-0"
        placeholderHasRetry={false}
        {...ownProps}
      />
    </section>
  );
};
