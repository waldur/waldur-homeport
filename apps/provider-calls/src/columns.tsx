import { formatDate, formatDaysUntil, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  OfferingTeamSlot,
  ProviderRequestedOffering,
} from 'waldur-js-client';
import { CellHint as Hint, Column } from 'waldur-table';
import { Badge } from 'waldur-ui';

import { InternalLink, PortalLink } from './components';
import { DASH, requestStateBadge, slotStatusBadge } from './format';
import { publicCallUrl, taskUrl } from './links';
import { proposalHref } from './router';

/** Shared by the Inbox and the full lists, so both read the same. */

/** "in 3 days"; an overdue one is a red pill, as the Inbox's overdue count. */
export const Due = ({
  at,
  overdue,
}: {
  at: string | null;
  overdue: boolean;
}) =>
  at ? (
    overdue ? (
      <Badge variant="danger" shape="pill">
        {formatDaysUntil(at)}
      </Badge>
    ) : (
      formatDaysUntil(at)
    )
  ) : (
    <span className="text-quaternary">{translate('No deadline')}</span>
  );

/**
 * Marks work that comes after the award: an extension's assessment or the
 * closing's report. Evaluation work, the usual case, carries no mark.
 */
export const PhaseBadge = ({ phase }: { phase?: string | null }) => {
  if (phase === 'extension') {
    return (
      <Badge variant="purple" shape="pill">
        {translate('Extension')}
      </Badge>
    );
  }
  if (phase === 'closing') {
    return (
      <Badge variant="indigo" shape="pill">
        {translate('Closing')}
      </Badge>
    );
  }
  return null;
};

const StepCell = ({ step, phase }: { step: string; phase?: string | null }) => (
  <span className="flex items-center gap-2">
    {step}
    <PhaseBadge phase={phase} />
  </span>
);

export const getTaskColumns = (): Column<MyTask>[] => [
  {
    id: 'needed',
    title: translate('What is needed'),
    render: ({ row: task }) => (
      <PortalLink href={taskUrl(task)}>{task.needed_label}</PortalLink>
    ),
  },
  {
    id: 'detail',
    title: translate('Offering or role'),
    render: ({ row: task }) => task.detail || DASH,
  },
  {
    id: 'proposal',
    title: translate('Proposal'),
    render: ({ row: task }) => (task.proposal_name ? task.proposal_name : DASH),
  },
  {
    id: 'step',
    title: translate('Step'),
    render: ({ row: task }) =>
      task.step_name ? (
        <StepCell step={task.step_name} phase={task.phase} />
      ) : (
        DASH
      ),
  },
  {
    id: 'call_name',
    title: translate('Call'),
    render: ({ row: task }) => task.call_name ?? DASH,
  },
  {
    id: 'due',
    title: translate('Due'),
    render: ({ row: task }) => (
      <Due at={task.due_at} overdue={task.is_overdue} />
    ),
  },
];

export const getRequestColumns = (): Column<ProviderRequestedOffering>[] => [
  {
    id: 'offering',
    orderField: 'offering__name',
    title: translate('Offering'),
    render: ({ row }) => row.offering_name,
  },
  {
    id: 'call',
    orderField: 'call__name',
    title: translate('Call'),
    render: ({ row }) => (
      <PortalLink href={publicCallUrl(row.call_uuid)}>
        {row.call_name}
      </PortalLink>
    ),
  },
  {
    id: 'round',
    title: translate('Current round'),
    render: ({ row }) =>
      row.current_round ? (row.current_round.name ?? DASH) : DASH,
  },
  {
    id: 'closes',
    title: translate('Closes'),
    render: ({ row }) =>
      row.current_round?.cutoff_time
        ? formatDate(row.current_round.cutoff_time)
        : DASH,
  },
  {
    id: 'requested',
    orderField: 'created',
    title: translate('Requested'),
    render: ({ row }) => formatDate(row.created),
  },
  {
    id: 'state',
    orderField: 'state',
    title: translate('State'),
    render: ({ row }) => {
      const badge = requestStateBadge(row.state);
      return (
        <Hint
          hint={
            row.state === 'canceled' && row.rejection_reason
              ? row.rejection_reason
              : null
          }
        >
          <Badge variant={badge.variant} shape="pill">
            {badge.label}
          </Badge>
        </Hint>
      );
    },
  },
  {
    id: 'proposals',
    title: translate('Proposals'),
    render: ({ row }) => row.proposals_count,
  },
];

export const getSlotColumns = (): Column<OfferingTeamSlot>[] => [
  {
    id: 'proposal',
    title: translate('Proposal'),
    render: ({ row: slot }) => {
      return (
        <InternalLink href={proposalHref(slot.proposal_uuid)}>
          {slot.proposal_name}
        </InternalLink>
      );
    },
  },
  {
    id: 'step',
    title: translate('Step'),
    render: ({ row: slot }) => (
      <StepCell step={slot.step_name} phase={slot.phase} />
    ),
  },
  {
    id: 'call',
    title: translate('Call'),
    render: ({ row: slot }) => slot.call_name,
  },
  {
    id: 'offering',
    title: translate('Offering'),
    render: ({ row: slot }) => slot.offering_name,
  },
  {
    id: 'holder',
    title: translate('Held by'),
    render: ({ row: slot }) =>
      slot.delegate_name ??
      (slot.stand_in
        ? translate('Nobody on the team: stand in')
        : translate('The offering managers')),
  },
  {
    id: 'status',
    title: translate('Status'),
    render: ({ row: slot }) => {
      const badge = slotStatusBadge(slot.status);
      return (
        <Badge variant={badge.variant} shape="pill">
          {badge.label}
        </Badge>
      );
    },
  },
  {
    id: 'due',
    title: translate('Due'),
    render: ({ row: slot }) => <Due at={slot.due_at} overdue={slot.overdue} />,
  },
];
