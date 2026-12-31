import { ShieldCheckIcon, WarningOctagonIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  ProposalRoleAssignment,
  proposalRoleAssignmentsConfirmNoConflict,
  proposalRoleAssignmentsList,
} from 'waldur-js-client';

import {
  ConflictCheckCard,
  myEvaluatorRolesFilter,
  ReportConflictDialog,
} from 'waldur-proposals';
import { Badge } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';

import { getArchivedCallReason, isRowOfArchivedCall } from '../archivedCall';
import { CoiDeclaration } from '../coi-declaration/CoiDeclaration';
import { coiStateLabel } from '../proposal-roles/constants';

import { MyReviewsLayout } from './MyReviewsLayout';
import { useMyWorkTitle } from './myWorkTitle';
import { useMyReviewsTabs } from './tabs';

/** Whether the role opens its proposal to the holder now. */
const opensProposal = (row: ProposalRoleAssignment) =>
  !row.awaits_expert_contract &&
  !row.awaits_coi_confirmation &&
  !row.has_standing_conflict;

/** Whether the holder may confirm having no conflict of interest now: once
 * the role asks for it, and once their expert contract, where the call
 * requires one, is signed. */
export const canConfirmNoConflict = (row: ProposalRoleAssignment) =>
  Boolean(row.awaits_coi_confirmation) && !row.awaits_expert_contract;

/**
 * A conflict can be reported while the role awaits the confirmation, or after
 * it: one may come to light later. Not once one is on record.
 */
export const canReportConflict = (row: ProposalRoleAssignment) =>
  row.is_active && !row.has_standing_conflict;

const ReportConflictAction: FC<{
  row: ProposalRoleAssignment;
  refetch(): void;
}> = ({ row, refetch }) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Report a conflict of interest')}
      action={() =>
        openDialog(ReportConflictDialog, {
          resolve: {
            assignment: row,
            refetch,
            invalidateQueries: [{ queryKey: ['my-evaluator-roles-count'] }],
          },
          size: 'md',
        })
      }
      disabled={isRowOfArchivedCall(row)}
      tooltip={isRowOfArchivedCall(row) ? getArchivedCallReason() : undefined}
      iconNode={<WarningOctagonIcon weight="bold" />}
      className="text-danger"
    />
  );
};

/** What the holder reads to decide on a conflict, before the proposal opens
 * to them. */
const ConflictCheckRow: FC<{ row: ProposalRoleAssignment }> = ({ row }) =>
  row.conflict_check ? (
    <ConflictCheckCard check={row.conflict_check} callUuid={row.call_uuid} />
  ) : null;

const ConfirmNoConflictAction: FC<{
  row: ProposalRoleAssignment;
  refetch(): void;
}> = ({ row, refetch }) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalRoleAssignmentsConfirmNoConflict({ path: { uuid: row.uuid } }),
    refetch,
    confirmation: {
      title: translate('Confirm no conflict of interest'),
      body: (
        <>
          {row.conflict_check ? (
            <div className="mb-4">
              <ConflictCheckCard
                check={row.conflict_check}
                callUuid={row.call_uuid}
              />
            </div>
          ) : null}
          <CoiDeclaration
            text={row.coi_declaration_text}
            fallback={translate(
              'I confirm that I have no conflict of interest with the proposal {proposal}: no personal, professional or financial tie to its applicants that could bias my evaluation.',
              { proposal: row.proposal_name },
            )}
          />
        </>
      ),
    },
    successMessage: translate('Thank you. The proposal is now open to you.'),
    errorMessage: translate('Unable to confirm.'),
    invalidateQueries: [{ queryKey: ['my-evaluator-roles-count'] }],
  });
  return (
    <ActionItem
      title={translate('Confirm no conflict of interest')}
      action={() => mutate()}
      disabled={isPending || isRowOfArchivedCall(row)}
      tooltip={isRowOfArchivedCall(row) ? getArchivedCallReason() : undefined}
      iconNode={<ShieldCheckIcon weight="bold" />}
    />
  );
};

/**
 * The evaluator roles the user holds on proposals -- as a rapporteur, say --
 * and the way to them. A role that asks for it opens its proposal only once
 * the holder has confirmed having no conflict of interest; on a call that
 * requires expert contracts, only once theirs is signed, and the
 * confirmation waits for it.
 */
export const MyEvaluatorRolesPage: FC = () => {
  const myWorkTitle = useMyWorkTitle();
  const tabs = useMyReviewsTabs();
  const user = useUser();

  const filter = useMemo(
    () => myEvaluatorRolesFilter(user?.uuid),
    [user?.uuid],
  );

  const tableProps = useTable({
    table: 'MyEvaluatorRoles',
    fetchData: createFetcher(proposalRoleAssignmentsList),
    filter,
  });

  const columns: Column<ProposalRoleAssignment>[] = [
    {
      title: translate('Proposal'),
      render: ({ row }) =>
        !opensProposal(row) ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-primary">{row.proposal_name}</span>
            {row.awaits_expert_contract && !row.has_standing_conflict ? (
              <Badge variant="warning" size="sm" shape="pill" tone="outline">
                {row.awaits_coi_confirmation
                  ? translate(
                      'Opens once your contract is signed and you confirm no conflict of interest',
                    )
                  : translate('Opens once your contract is signed')}
              </Badge>
            ) : null}
          </div>
        ) : (
          <Link
            state="proposals.manage-proposal"
            params={{ proposal_uuid: row.proposal_uuid }}
            label={row.proposal_name}
          />
        ),
    },
    {
      title: translate('Call'),
      render: ({ row }) => <span>{row.call_name}</span>,
    },
    {
      title: translate('Role'),
      render: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <span>{row.role_name}</span>
          {row.is_lead && (
            <Badge variant="primary" size="sm" shape="pill" tone="outline">
              {translate('Lead')}
            </Badge>
          )}
        </div>
      ),
    },
    {
      title: translate('Conflict of interest'),
      render: ({ row }) =>
        row.has_standing_conflict ? (
          <Badge variant="danger" size="sm" shape="pill" tone="outline">
            {coiStateLabel(row)}
          </Badge>
        ) : row.awaits_coi_confirmation ? (
          <Badge variant="warning" size="sm" shape="pill" tone="outline">
            {/* The confirmation is taken once the contract is signed. */}
            {row.awaits_expert_contract
              ? translate('Waiting for your contract')
              : coiStateLabel(row)}
          </Badge>
        ) : (
          <span className="text-quaternary">{coiStateLabel(row)}</span>
        ),
    },
    {
      title: translate('Assigned'),
      render: ({ row }) => <span>{formatDate(row.created)}</span>,
    },
  ];

  return (
    <MyReviewsLayout>
      <Table<ProposalRoleAssignment>
        {...tableProps}
        columns={columns}
        title={myWorkTitle}
        tabs={tabs}
        verboseName={translate('evaluator roles')}
        rowActions={({ row, fetch }) =>
          canReportConflict(row) ? (
            <ActionsDropdown
              row={row}
              refetch={fetch}
              actions={[
                ...(canConfirmNoConflict(row)
                  ? [
                      ({ row, refetch }) => (
                        <ConfirmNoConflictAction row={row} refetch={refetch} />
                      ),
                    ]
                  : []),
                ({ row, refetch }) => (
                  <ReportConflictAction row={row} refetch={refetch} />
                ),
              ]}
            />
          ) : null
        }
        expandableRow={ConflictCheckRow}
        isRowExpandable={(row) => Boolean(row.conflict_check)}
      />
    </MyReviewsLayout>
  );
};
