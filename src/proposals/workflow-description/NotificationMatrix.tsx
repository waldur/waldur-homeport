import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useMemo } from 'react';
import { WorkflowDescription, WorkflowDescriptionFlag } from 'waldur-js-client';

import {
  NotificationMatrixRow,
  notificationMatrixRows,
  NotificationRulesTable,
} from 'waldur-proposals';
import {
  AlwaysSentTable,
  AlwaysSentTableProps,
} from 'waldur-proposals/src/notifications/AlwaysSentTable';
import { Badge, Tabs, TabsItem, SingleProperty } from 'waldur-ui';

import { translate } from '@/i18n';
import {
  severityLabel,
  severityVariant,
} from '@/proposals/workflow-check/findings';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';

import { explainRef } from './explain';
import { useCanEditMail } from './mail/canEditMail';
import { triggerLabel } from './mail/labels';
import { MailTarget } from './mail/queries';
import { useOpenMailDialog } from './mail/useOpenMailDialog';
import { useValidationTableExport } from './validationExport';

/** What a notification sub-tab shows, in a line. */
export const notificationTabIntro = (value: string): string =>
  ({
    rules: translate('Who is mailed on each event of each step.'),
    flags: translate('What looks wrong in the notification rules.'),
    'always-sent': translate(
      'Mail sent without a rule. Switch off what this call should not send.',
    ),
  })[value];

/** Why a rule was flagged, and what it rests on. */
const whyText = (
  flag: WorkflowDescriptionFlag,
  description: WorkflowDescription,
): string =>
  [flag.message, ...flag.because.map((ref) => explainRef(ref, description))]
    .filter(Boolean)
    .join(' ');

const FlagsList: FC<{
  flags: WorkflowDescriptionFlag[];
  description: WorkflowDescription;
}> = ({ flags, description }) => {
  const tableProps = useRowsTable('WorkflowNotificationFlags', flags, flags);
  const exportProps = useValidationTableExport();
  const names = new Map(description.steps.map((s) => [s.key, s.name]));
  const kindLabel = (kind: string) =>
    ({
      missing: translate('Nobody is told'),
      duplicate: translate('Told twice'),
      unreachable: translate('Reaches nobody'),
      leak_risk: translate('May tell the applicant too much'),
    })[kind] ?? kind;
  const columns: Column<WorkflowDescriptionFlag>[] = [
    {
      title: translate('Problem'),
      // Four short columns, spread evenly across the table.
      width: '25%',
      export: (row) =>
        `${kindLabel(row.kind)} (${
          row.severity === 'warning' ? translate('warning') : translate('note')
        })`,
      render: ({ row }) => (
        <span className="text-primary">{kindLabel(row.kind)}</span>
      ),
    },
    {
      title: translate('Step'),
      width: '25%',
      export: (row) => (row.step ? (names.get(row.step) ?? row.step) : ''),
      render: ({ row }) => (
        <>{row.step ? (names.get(row.step) ?? row.step) : ''}</>
      ),
    },
    {
      title: translate('When'),
      width: '25%',
      export: (row) => (row.trigger ? triggerLabel(row.trigger) : ''),
      render: ({ row }) => <>{row.trigger ? triggerLabel(row.trigger) : ''}</>,
    },
    {
      title: translate('Severity'),
      width: '25%',
      export: (row) => severityLabel(row.severity),
      render: ({ row }) => (
        <Badge
          variant={severityVariant(row.severity)}
          size="sm"
          shape="pill"
          tone="outline"
        >
          {severityLabel(row.severity)}
        </Badge>
      ),
    },
    {
      title: translate('Why'),
      // Shown in the expanded row; kept here for the export.
      visible: false,
      export: (row) => whyText(row, description),
      render: ({ row }) => <>{whyText(row, description)}</>,
    },
  ];
  return (
    <section data-testid="notification-flags">
      <Table<WorkflowDescriptionFlag>
        {...tableProps}
        {...exportProps}
        showPageSizeSelector
        columns={columns}
        verboseName={translate('Rules to look at')}
        hideTitle
        hasActionBar={false}
        cardBordered={false}
        bodyClassName="p-0"
        className="[&_[data-slot=table-responsive]]:[container-type:inline-size]"
        placeholderHasRetry={false}
        expandableRow={({ row }) => (
          <ExpandableContainer>
            {/* Wraps to the width the table shows; see FindingDetails. */}
            <div className="sticky left-0 w-[calc(100cqw-64px)]">
              <SingleProperty
                termWidth="120px"
                label={translate('Why')}
                value={whyText(row, description)}
              />
            </div>
          </ExpandableContainer>
        )}
      />
    </section>
  );
};

/** The mail sent without a rule, its Export in the panel's header too. */
const AlwaysSentList: FC<
  Pick<AlwaysSentTableProps, 'mails' | 'callUuid' | 'onOpen'>
> = (props) => (
  <AlwaysSentTable
    {...props}
    canEdit={useCanEditMail(props.callUuid)}
    tableProps={useValidationTableExport()}
  />
);

/** The rules, their Export in the validation panel's header. */
const RulesTable: FC<{
  rows: NotificationMatrixRow[];
  onOpen?(target: MailTarget): void;
}> = ({ rows, onOpen }) => (
  <NotificationRulesTable
    rows={rows}
    onOpen={onOpen}
    tableProps={useValidationTableExport()}
  />
);

interface NotificationMatrixProps {
  description: WorkflowDescription;
  hideDisabled?: boolean;
  /** The call the mails are of; the page's call when left out. */
  callUuid?: string;
}

/**
 * The sub-tabs of the notification matrix: the rules by step and event
 * against audience, the flags raised over them and the mail sent regardless
 * of rules. For a page that draws the tab strip itself, e.g. in its header.
 */
export const useNotificationTabs = ({
  description,
  hideDisabled,
  callUuid,
}: NotificationMatrixProps): TabsItem[] => {
  const { params } = useCurrentStateAndParams();
  const openMail = useOpenMailDialog(callUuid ?? params.call_uuid);
  const onOpen = callUuid || params.call_uuid ? openMail : undefined;
  const rows = useMemo(
    () => notificationMatrixRows(description, hideDisabled),
    [description, hideDisabled],
  );
  const flags = description.notifications.flags;
  const warnings = flags.filter((flag) => flag.severity === 'warning').length;
  return [
    {
      value: 'rules',
      title: translate('Rules'),
      content: <RulesTable rows={rows} onOpen={onOpen} />,
    },
    {
      value: 'flags',
      title: translate('To look at'),
      // The warnings, as the page's tab counts them; the notes only
      // when there is nothing more pressing.
      count: warnings || flags.length,
      // Coloured like the page's tab while there are warnings; notes
      // alone are a plain tally.
      countVariant: warnings ? 'warning' : 'neutral',
      countLabel: warnings
        ? warnings === 1
          ? translate('1 warning')
          : translate('{count} warnings', { count: warnings })
        : flags.length === 1
          ? translate('1 note')
          : translate('{count} notes', { count: flags.length }),
      // Left out when the rules raise nothing.
      hidden: flags.length === 0,
      content: <FlagsList flags={flags} description={description} />,
    },
    {
      value: 'always-sent',
      title: translate('Other mail'),
      content: (
        <AlwaysSentList
          mails={description.notifications.always_sent}
          onOpen={onOpen}
          callUuid={callUuid ?? params.call_uuid}
        />
      ),
    },
  ];
};

/**
 * Every notification rule of the call, by step and event against audience,
 * with the flags raised over them and the mail sent regardless of rules.
 */
export const NotificationMatrix: FC<NotificationMatrixProps> = (props) => (
  <Tabs
    defaultValue="rules"
    listProps={{ variant: 'segmented', className: 'mb-3' }}
    items={useNotificationTabs(props)}
  />
);
