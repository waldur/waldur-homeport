import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowDescriptionRule } from 'waldur-js-client';
import { Column, Table, TableProps, useRowsTable } from 'waldur-table';
import { LinkButton, Tooltip } from 'waldur-ui';

import {
  DISABLED_STEP_ROW_CLASS,
  DisabledStepBadge,
} from '../workflow/StepGroupHeader';

import { CustomisedMark } from './CustomisedMark';
import { RECIPIENTS, recipientLabel, triggerLabel } from './labels';
import {
  notificationMatrixExportFields,
  notificationMatrixExportRows,
  NotificationMatrixRow,
} from './matrixExport';
import { MailTarget } from './queries';

const ruleLabel = (rule: WorkflowDescriptionRule): string =>
  (rule.proposal_role || translate('Mail')) +
  (rule.enabled ? '' : ` (${translate('disabled')})`);

const RuleCell: FC<{
  rules: WorkflowDescriptionRule[];
  onOpen?(rule: WorkflowDescriptionRule): void;
}> = ({ rules, onOpen }) => (
  <div className="flex flex-col items-start gap-1">
    {rules.map((rule, index) => (
      <span
        key={index}
        className="inline-flex items-center gap-1"
        data-testid="notification-rule"
      >
        <Tooltip
          label={
            rule.actors.length
              ? translate('Mail {template} to {who}. Click to see it.', {
                  template: 'workflow_step_event',
                  who: rule.actors.join(', '),
                })
              : translate('Resolves to nobody on this call.')
          }
        >
          {onOpen ? (
            <LinkButton
              aria-label={translate('Open the mail')}
              onClick={() => onOpen(rule)}
            >
              {ruleLabel(rule)}
            </LinkButton>
          ) : (
            <span>{ruleLabel(rule)}</span>
          )}
        </Tooltip>
        {rule.customised && <CustomisedMark forStep={rule.step_customised} />}
      </span>
    ))}
  </div>
);

/**
 * The notification rules by step and event, against whom they mail: a cell
 * opens its rule's mail.
 */
export const NotificationRulesTable: FC<{
  rows: NotificationMatrixRow[];
  onOpen?(target: MailTarget): void;
  /** The audiences given a column; every one by default. */
  recipients?: readonly string[];
  /** Name a step on the first of its events only; read out on each. */
  namesStepOnce?: boolean;
  /** What the page around the table adds, its Export for one. */
  tableProps?: Partial<TableProps<NotificationMatrixRow>>;
}> = ({
  rows,
  onOpen,
  recipients = RECIPIENTS,
  namesStepOnce,
  tableProps: ownProps,
}) => {
  const tableProps = useRowsTable('WorkflowNotificationMatrix', rows, rows, {
    exportFields: notificationMatrixExportFields,
    exportData: notificationMatrixExportRows,
  });
  // One set of columns while the opener stays the same: new render
  // functions would remount every cell on each render, and the "Open the
  // mail" button focused when the dialog opened would be gone when it closes,
  // dropping focus to the page instead of back on it.
  const columns = useMemo<Column<NotificationMatrixRow>[]>(
    () => [
      {
        title: translate('Step'),
        rowHeader: true,
        render: ({ row }) =>
          namesStepOnce && !row.opensStep ? (
            <span className="sr-only">{row.stepName}</span>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span className="text-primary">{row.stepName}</span>
              {!row.stepEnabled && <DisabledStepBadge />}
            </span>
          ),
      },
      {
        title: translate('Event'),
        render: ({ row }) => <>{triggerLabel(row.trigger, row.daysBefore)}</>,
      },
      ...recipients.map((recipient) => ({
        id: recipient,
        title: recipientLabel(recipient),
        // The mails are buttons: an ellipsis cell clips their focus ring.
        ellipsis: false,
        render: ({ row }: { row: NotificationMatrixRow }) => (
          <RuleCell
            rules={row.rules.filter((rule) => rule.recipient === recipient)}
            onOpen={
              onOpen
                ? (rule) =>
                    onOpen({
                      step: row.stepKey,
                      stepName: row.stepName,
                      trigger: rule.trigger,
                      recipient: rule.recipient,
                      daysBefore: rule.days_before,
                      proposalRole: rule.proposal_role,
                    })
                : undefined
            }
          />
        ),
      })),
    ],
    [onOpen, recipients, namesStepOnce],
  );
  return (
    <section data-testid="notification-rules">
      <Table<NotificationMatrixRow>
        {...tableProps}
        showPageSizeSelector
        columns={columns}
        verboseName={translate('Notification rules')}
        rowClass={({ row }) => (row.stepEnabled ? '' : DISABLED_STEP_ROW_CLASS)}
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
