import { FC, useCallback, useMemo } from 'react';
import { Form, useFormState } from 'react-final-form';
import { CallReviewerPool, callReviewerPoolsList } from 'waldur-js-client';

import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { canManageCallReviews } from '@/proposals/utils';
import { SelectFilter } from '@/table';
import { createFetcher } from '@/table/api';
import {
  CallReviewerPoolsFilter,
  CallReviewerPoolsFilterFormId,
  InvitationStatusOptions,
  selectCallReviewerPoolsFilter,
} from '@/table/generated/CallReviewerPoolsFilter';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';

import { InviteReviewerButton } from './InviteReviewerButton';
import { PoolSummaryButton } from './PoolSummaryButton';
import { ReviewerCoi } from './ReviewerCoi';
import { ReviewerInvitationDetails } from './ReviewerInvitationDetails';
import { ReviewerInvitationStatus } from './ReviewerInvitationStatus';
import { ReviewerNameAndEmail } from './ReviewerNameAndEmail';
import { ReviewerPoolExpandableRow } from './ReviewerPoolExpandableRow';
import { ReviewerReviews } from './ReviewerReviews';
import { ReviewerRowActions } from './ReviewerRowActions';
import { useReviewerPoolTabs } from './tabs';
import { CallReviewerPoolExtended } from './types';

interface ReviewerPoolSectionProps {
  call: Call;
  refetch: () => void;
}

const ReviewerPoolSectionTable: FC<ReviewerPoolSectionProps> = ({ call }) => {
  const { values } = useFormState();
  const canManage = canManageCallReviews(useUser(), call);

  const formFilters = useMemo(
    () => selectCallReviewerPoolsFilter(values),
    [values],
  );

  const tabs = useReviewerPoolTabs();

  // On a call whose team is per round, each round has its own pool.
  const perRound = call.team_scope === 'round';
  const roundOptions = useMemo(
    () =>
      // Earliest first, as the rounds follow each other.
      [...(call.rounds ?? [])]
        .sort((a, b) => a.start_time.localeCompare(b.start_time))
        .map((round) => ({ value: round.uuid, label: round.name })),
    [call.rounds],
  );

  const filter = useMemo(
    () => ({
      call_uuid: call.uuid,
      ...(perRound && values.round && { round_uuid: values.round.value }),
      ...formFilters,
    }),
    [formFilters, perRound, values.round],
  );

  const tableProps = useTable({
    table: 'CallReviewerPoolTable',
    fetchData: createFetcher(callReviewerPoolsList),
    filter,
  });

  const columns = useMemo(
    () => [
      {
        id: 'reviewer',
        title: translate('Reviewer'),
        render: ReviewerNameAndEmail,
        keys: [
          'reviewer_name',
          'reviewer_email',
          'invited_email',
          'invited_user_name',
          'reviewer_standing',
        ],
      },
      ...(perRound
        ? [
            {
              id: 'round',
              title: translate('Round'),
              render: ({ row }: { row: CallReviewerPool }) => (
                <span>{row.round_name ?? translate('Every round')}</span>
              ),
              filter: 'round',
              inlineFilter: (row: CallReviewerPool) =>
                roundOptions.find((option) => option.value === row.round_uuid),
              keys: ['round_name', 'round_uuid'],
            },
          ]
        : []),
      {
        id: 'status',
        title: translate('Status'),
        render: ReviewerInvitationStatus,
        filter: 'invitation_status',
        inlineFilter: (row) =>
          InvitationStatusOptions.filter(
            (op) => op.value === row.invitation_status,
          ),
        keys: [
          'invitation_status',
          'invitation_status_display',
          'invitation_expires_at',
          'decline_reason',
          'override_reason',
          'overridden_by_name',
        ],
      },
      {
        id: 'reviews',
        title: translate('Reviews'),
        render: ({ row }: { row: CallReviewerPoolExtended }) => (
          <ReviewerReviews row={row} call={call} />
        ),
        keys: [
          'reviews_in_progress',
          'reviews_completed',
          'reviewer_uuid',
          'invited_user',
          'reviewer_name',
          'invited_user_name',
        ],
      },
      {
        id: 'coi',
        title: translate('COI'),
        render: ReviewerCoi,
        keys: ['coi_count', 'coi_by_severity'],
        optional: true,
      },
      {
        id: 'invited',
        title: translate('Invited'),
        render: ReviewerInvitationDetails,
        keys: ['invited_at', 'invitation_expires_at'],
      },
      {
        id: 'assignments',
        title: translate('Assignments'),
        render: ({ row }: { row: CallReviewerPool }) => (
          <span>
            {row.current_assignments}
            {row.max_assignments ? ` / ${row.max_assignments}` : ''}
          </span>
        ),
        keys: ['current_assignments', 'max_assignments'],
      },
      {
        id: 'expertise',
        title: translate('Expertise match'),
        render: ({ row }: { row: CallReviewerPool }) => (
          <span>
            {row.expertise_match_score !== null &&
            row.expertise_match_score !== undefined
              ? `${Math.round(row.expertise_match_score * 100)}%`
              : '-'}
          </span>
        ),
        keys: ['expertise_match_score'],
        optional: true,
      },
    ],
    [call, perRound],
  );

  // The expanded row links each conflict's proposal into the call's
  // organization, so it is given the call.
  const ExpandableRow = useCallback(
    ({ row }) => <ReviewerPoolExpandableRow row={row} call={call} />,
    [call],
  );

  return (
    <Table
      {...tableProps}
      columns={columns}
      title={translate('Reviewer pool')}
      tabs={tabs}
      verboseName={translate('reviewer pool members')}
      showPageSizeSelector
      hasQuery
      filters={
        <>
          <CallReviewerPoolsFilter />
          {perRound ? (
            <SelectFilter
              title={translate('Round')}
              name="round"
              placeholder={translate('All rounds')}
              options={roundOptions}
              getValueLabel={(value) => value?.label}
              isClearable
            />
          ) : null}
        </>
      }
      hasOptionalColumns
      expandableRow={ExpandableRow}
      rowActions={({ row }: { row: CallReviewerPoolExtended }) => (
        <ReviewerRowActions
          row={row}
          call={call}
          refetch={tableProps.fetch}
          canManage={canManage}
        />
      )}
      tableActions={
        <>
          <PoolSummaryButton />
          {canManage && (
            <InviteReviewerButton call={call} refetch={tableProps.fetch} />
          )}
        </>
      }
      formId={CallReviewerPoolsFilterFormId}
    />
  );
};

export const ReviewerPoolSection: FC<any> = (props) => (
  <Form
    onSubmit={() => {}}
    subscription={{
      values: true,
    }}
  >
    {() => <ReviewerPoolSectionTable {...props} />}
  </Form>
);
