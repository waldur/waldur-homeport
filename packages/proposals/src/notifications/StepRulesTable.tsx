import {
  EnvelopeSimpleIcon,
  PaintBrushIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStepNotificationRule,
  WorkflowDescription,
} from 'waldur-js-client';
import { ActionsDropdown, Column, Table, useTable } from 'waldur-table';
import { Badge, MenuActionItem } from 'waldur-ui';

import { splitEmailList } from '../emailList';
import { useCallWorkflowDescription } from '../workflow-description/queries';

import { isApplicantAudience, recipientLabel, triggerLabel } from './labels';
import { useDeleteRule } from './MailRuleForm';
import { matchesMail, useProposalTeamRoles } from './queries';

/** The pages of one mail: as it is sent, the rule sending it, its words. */
export type StepMailPage = 'preview' | 'rule' | 'wording';

/** Whose wording the rule's mail is sent in, from the call's description. */
const wordingBadge = (
  description: WorkflowDescription | undefined,
  stepKey: string,
  rule: CallWorkflowStepNotificationRule,
) => {
  const described = description?.steps
    .find((step) => step.key === stepKey)
    ?.notifications.find((row) =>
      matchesMail(row, {
        trigger: rule.trigger,
        recipient: rule.recipient,
        daysBefore: rule.days_before,
      }),
    );
  if (!described?.customised) return null;
  return (
    <Badge variant="primary" size="sm" shape="pill" tone="outline">
      {described.step_customised
        ? translate('Customized for this step')
        : translate('Customized')}
    </Badge>
  );
};

/** The notification rules of one step, and what can be done with each. */
export const StepRulesTable: FC<{
  /** The table's name in the tables store: one for each place it shows. */
  table: string;
  callUuid: string;
  stepKey: string;
  /** The step, which tells whether the applicant completes it. */
  step?: { completer?: string | null };
  rules: CallWorkflowStepNotificationRule[];
  canEdit: boolean;
  onOpen(rule: CallWorkflowStepNotificationRule, page: StepMailPage): void;
  /** Draws the table as a card of its own, with `tableActions` above it.
   * Otherwise the place around it draws the frame. */
  card?: boolean;
  tableActions?: ReactNode;
}> = ({
  table,
  callUuid,
  stepKey,
  step,
  rules,
  canEdit,
  onOpen,
  card = false,
  tableActions,
}) => {
  const { data: description } = useCallWorkflowDescription(callUuid);
  const { data: teamRoles } = useProposalTeamRoles();
  // An applicant rule's proposal roles, by their current names.
  const notifiedRoles = (row: CallWorkflowStepNotificationRule) => {
    const names = row.notified_proposal_roles ?? [];
    if (!names.length) return translate('All team roles');
    return names
      .map((name) => {
        const role = teamRoles?.find((candidate) => candidate.name === name);
        return role?.description || name;
      })
      .join(', ');
  };
  const remove = useDeleteRule(callUuid);
  const tableProps = useTable<CallWorkflowStepNotificationRule>({
    table,
    fetchData: () =>
      Promise.resolve({ rows: rules, resultCount: rules.length }),
  });
  const columns: Column<CallWorkflowStepNotificationRule>[] = [
    {
      title: translate('Event'),
      render: ({ row }) => <>{triggerLabel(row.trigger, row.days_before)}</>,
    },
    {
      title: translate('Audience'),
      render: ({ row }) => {
        const extra = splitEmailList(row.extra_emails);
        return (
          <>
            {recipientLabel(row.recipient)}
            {row.proposal_role_name ? ` (${row.proposal_role_name})` : ''}
            {isApplicantAudience(row.recipient, step)
              ? ` (${notifiedRoles(row)})`
              : ''}
            {extra.length > 0 && (
              <div
                className="text-quaternary text-sm"
                data-testid="rule-extra-emails"
              >
                {translate('Copied to: {addresses}', {
                  addresses: extra.join(', '),
                })}
              </div>
            )}
          </>
        );
      },
    },
    {
      title: translate('State'),
      render: ({ row }) =>
        row.is_enabled === false ? (
          <Badge variant="neutral" size="sm" shape="pill" tone="outline">
            {translate('Disabled')}
          </Badge>
        ) : (
          <Badge variant="success" size="sm" shape="pill" tone="outline">
            {translate('Enabled')}
          </Badge>
        ),
    },
    {
      title: translate('Wording'),
      render: ({ row }) =>
        wordingBadge(description, stepKey, row) ?? (
          <span className="text-quaternary">{translate('Default')}</span>
        ),
    },
  ];
  return (
    <Table<CallWorkflowStepNotificationRule>
      {...tableProps}
      rows={rules}
      columns={columns}
      rowKey="uuid"
      verboseName={translate('notification rules')}
      hideTitle
      hasActionBar={Boolean(tableActions)}
      tableActions={tableActions}
      // A few rows need no room kept.
      minHeight="auto"
      {...(card
        ? {
            // Above phone width: a 44px band, inset like the cells, the
            // actions at its right. A phone keeps the table's own toolbar
            // layout.
            headerClassName:
              'page-sm:h-11 page-sm:min-h-11 page-sm:py-0 page-sm:mx-0! page-sm:px-4! page-sm:*:my-0 page-sm:[&_.grow]:justify-end',
            fullWidth: true,
            // The card frames header and rows: no second frame round the rows.
            className: '[&_[data-slot=table-responsive]]:border-0!',
          }
        : { cardBordered: false, bodyClassName: 'p-0' })}
      hasPagination={false}
      placeholderHasRetry={false}
      rowActions={({ row }) => (
        <ActionsDropdown row={row}>
          <MenuActionItem
            label={translate('See the mail')}
            action={() => onOpen(row, 'preview')}
            iconNode={<EnvelopeSimpleIcon weight="bold" />}
          />
          {canEdit && (
            <MenuActionItem
              label={translate('Edit the rule')}
              action={() => onOpen(row, 'rule')}
              iconNode={<PencilSimpleIcon weight="bold" />}
            />
          )}
          {canEdit && (
            <MenuActionItem
              label={translate('Change the wording')}
              action={() => onOpen(row, 'wording')}
              iconNode={<PaintBrushIcon weight="bold" />}
            />
          )}
          {canEdit && (
            <MenuActionItem
              label={translate('Delete')}
              action={() => remove(row)}
              iconNode={<TrashIcon weight="bold" />}
              iconColor="danger"
              className="text-danger"
            />
          )}
        </ActionsDropdown>
      )}
    />
  );
};
