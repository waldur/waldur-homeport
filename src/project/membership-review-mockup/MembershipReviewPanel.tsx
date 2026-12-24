import { createContext, FC, useContext, useMemo, useState } from 'react';

import {
  Badge,
  BaseButton,
  HelpIcon,
  SegmentedControl,
  usePageBreakpointDown,
  WarningTip,
} from 'waldur-ui';

import { formatDate, formatRelative } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';
import { renderFieldOrDash } from '@/table/utils';

import { Decision, daysUntil, isStale, MockMember } from './mockData';
import { RemoveMembersDialog } from './RemoveMembersDialog';

type Decisions = Record<string, Decision>;

const DecisionsContext = createContext<{
  decisions: Decisions;
  decide: (uuid: string, decision: Decision) => void;
}>({ decisions: {}, decide: () => undefined });

const MemberCell: FC<{ row: MockMember }> = ({ row }) => (
  <div className="flex flex-col">
    <span className="text-primary">
      {row.full_name}
      {row.is_self && (
        <Badge variant="neutral" shape="pill" className="ms-2">
          {translate('You')}
        </Badge>
      )}
    </span>
    <span className="text-sm text-tertiary truncate">{row.email}</span>
  </div>
);

const LastSignInCell: FC<{ row: MockMember }> = ({ row }) => (
  <div className="flex items-center gap-2">
    {renderFieldOrDash(row.last_sign_in && formatRelative(row.last_sign_in))}
    {isStale(row) && (
      <Badge variant="warning" shape="pill">
        {row.last_sign_in
          ? translate('Inactive 6+ months')
          : translate('Never signed in')}
      </Badge>
    )}
  </div>
);

const ExpiresCell: FC<{ row: MockMember }> = ({ row }) =>
  row.expires ? (
    <div className="flex items-center gap-2">
      {formatDate(row.expires)}
      {daysUntil(row.expires) < 30 && (
        <Badge variant="warning" shape="pill">
          {translate('Ends in {days} days', { days: daysUntil(row.expires) })}
        </Badge>
      )}
    </div>
  ) : (
    <>{translate('No end date')}</>
  );

const DecisionCell: FC<{ row: MockMember }> = ({ row }) => {
  const { decisions, decide } = useContext(DecisionsContext);
  if (row.is_self || row.locked_reason) {
    return (
      <span className="flex items-center gap-1 text-tertiary">
        {translate('Kept')}
        <HelpIcon
          label={
            row.locked_reason ??
            translate('You cannot remove yourself in your own review.')
          }
        />
      </span>
    );
  }
  return (
    <SegmentedControl
      size="sm"
      aria-label={translate('Decision for {name}', { name: row.full_name })}
      options={[
        { value: 'keep', label: translate('Keep') },
        { value: 'remove', label: translate('Remove') },
      ]}
      value={decisions[row.uuid] ?? ''}
      onValueChange={(value) => decide(row.uuid, value as Decision)}
    />
  );
};

const getColumns = (): Column<MockMember>[] => [
  { title: translate('Member'), render: MemberCell, id: 'member' },
  { title: translate('Decision'), render: DecisionCell, id: 'decision' },
  {
    title: translate('Role'),
    render: ({ row }) => <>{row.role}</>,
    id: 'role',
  },
  {
    title: translate('Joined'),
    render: ({ row }) => <>{formatDate(row.joined)}</>,
    id: 'joined',
  },
  {
    title: (
      <span className="flex items-center gap-1">
        {translate('Last sign-in')}
        <WarningTip
          label={translate(
            'Needs new data: the team list does not include the last sign-in yet.',
          )}
        />
      </span>
    ),
    render: LastSignInCell,
    id: 'last_sign_in',
  },
  { title: translate('Role ends'), render: ExpiresCell, id: 'expires' },
];

type ShowFilter = 'all' | 'undecided' | 'hints';

interface MembershipReviewPanelProps {
  members: MockMember[];
  /** Another manager completed the review while this one was open. */
  completedByOther?: boolean;
}

const isDecidable = (member: MockMember) =>
  !member.is_self && !member.locked_reason;

export const MembershipReviewPanel: FC<MembershipReviewPanelProps> = ({
  members,
  completedByOther,
}) => {
  const { openDialog } = useModal();
  // On a phone the table scrolls sideways; pinning the decision keeps the
  // Keep/Remove choice in view while the other columns slide under it.
  const isPhone = usePageBreakpointDown('sm');
  const [decisions, setDecisions] = useState<Decisions>({});
  const [show, setShow] = useState<ShowFilter>('all');

  const decidable = members.filter(isDecidable);
  const undecided = decidable.filter((member) => !decisions[member.uuid]);
  const toRemove = decidable.filter(
    (member) => decisions[member.uuid] === 'remove',
  );

  const rows = useMemo(
    () =>
      members.filter((member) =>
        show === 'undecided'
          ? isDecidable(member) && !decisions[member.uuid]
          : show === 'hints'
            ? isStale(member) ||
              (member.expires && daysUntil(member.expires) < 30)
            : true,
      ),
    // Decisions only move rows when the "Undecided" view is on.
    [members, show, show === 'undecided' ? decisions : null],
  );
  const tableProps = useRowsTable<MockMember>(
    `membership-review-mock-${members.length}`,
    rows,
    rows,
  );

  const context = useMemo(
    () => ({
      decisions,
      decide: (uuid: string, decision: Decision) =>
        setDecisions((current) => ({ ...current, [uuid]: decision })),
    }),
    [decisions],
  );

  const keepUndecided = () =>
    setDecisions((current) => ({
      ...current,
      ...Object.fromEntries(undecided.map((member) => [member.uuid, 'keep'])),
    }));

  const complete = () =>
    openDialog(RemoveMembersDialog, {
      resolve: { members: toRemove, kept: members.length - toRemove.length },
      size: 'md',
    });

  const hintCount = members.filter(
    (member) =>
      isStale(member) || (member.expires && daysUntil(member.expires) < 30),
  ).length;

  return (
    <DecisionsContext.Provider value={context}>
      <Table<MockMember>
        {...tableProps}
        pinnedColumnKeys={isPhone ? ['decision'] : tableProps.pinnedColumnKeys}
        columns={getColumns()}
        title={translate('Members to review')}
        verboseName={translate('members')}
        hideRefresh
        minHeight="auto"
        placeholderHasRetry={false}
        tableActions={
          <SegmentedControl
            size="sm"
            aria-label={translate('Show')}
            options={[
              {
                value: 'all',
                label: translate('All ({count})', { count: members.length }),
              },
              {
                value: 'undecided',
                label: translate('Undecided ({count})', {
                  count: undecided.length,
                }),
              },
              {
                value: 'hints',
                label: translate('May have left ({count})', {
                  count: hintCount,
                }),
              },
            ]}
            value={show}
            onValueChange={(value) => setShow(value as ShowFilter)}
          />
        }
      />
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        <span className="me-auto text-sm text-tertiary">
          {translate('{decided} of {total} decided, {removed} to remove', {
            decided: decidable.length - undecided.length,
            total: decidable.length,
            removed: toRemove.length,
          })}
        </span>
        <BaseButton
          variant="tertiary"
          label={translate('Keep all undecided')}
          disabled={!undecided.length || completedByOther}
          tooltip={
            completedByOther
              ? translate('This review has already been completed.')
              : !undecided.length
                ? translate('Every member has a decision.')
                : undefined
          }
          onClick={keepUndecided}
        />
        <BaseButton
          variant="primary"
          label={translate('Complete review')}
          disabled={Boolean(undecided.length) || completedByOther}
          tooltip={
            completedByOther
              ? translate('This review has already been completed.')
              : undecided.length
                ? translate('Decide on every member first.')
                : undefined
          }
          onClick={complete}
        />
      </div>
    </DecisionsContext.Provider>
  );
};
