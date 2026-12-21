import { SignatureIcon } from '@phosphor-icons/react';
import { FC, useCallback, useMemo, useState } from 'react';
import {
  ExpertAssignment,
  ExpertContractRow,
  proposalExpertContractsExpertsList,
} from 'waldur-js-client';

import { Badge, Switch } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { Call } from '@/proposals/types';
import { getCallReadOnlyReason } from '@/proposals/utils';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown, ActionsMenu } from '@/table/ActionsDropdown';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

const ExpertContractFormDialog = lazyComponent(() =>
  import('./ExpertContractFormDialog').then((module) => ({
    default: module.ExpertContractFormDialog,
  })),
);

const RecordSignatureDialog = lazyComponent(() =>
  import('./RecordSignatureDialog').then((module) => ({
    default: module.RecordSignatureDialog,
  })),
);

const EXPERTS_TABLE = 'ExpertContractsExperts';

const assignmentKindLabel = (kind: ExpertAssignment['kind']) =>
  ({
    panel_member: translate('Panel member'),
    reviewer: translate('Reviewer'),
    panel_chair: translate('Panel chair'),
    panel_vice_chair: translate('Panel vice-chair'),
    evaluator: translate('Evaluator'),
  })[kind];

/** What the expert was named for on the round, one line each. */
const describeAssignment = (assignment: ExpertAssignment) =>
  assignment.kind === 'evaluator'
    ? translate('{role} on {proposal}', {
        role: assignment.name,
        proposal: assignment.proposal_name,
      })
    : assignmentKindLabel(assignment.kind);

/** A row key: one expert on one round. */
const withRowKey = (rows: ExpertContractRow[]) =>
  rows.map((row) => ({
    ...row,
    uuid: `${row.user_uuid}-${row.round_uuid ?? 'call'}`,
  }));

const ContractStateBadge: FC<{ row: ExpertContractRow }> = ({ row }) => {
  if (row.pending) {
    return (
      <Badge variant="warning" size="sm" shape="pill" tone="outline">
        {translate('Waiting for contract')}
      </Badge>
    );
  }
  switch (row.contract_state) {
    case 'signed':
      return (
        <Badge variant="success" size="sm" shape="pill" tone="outline">
          {translate('Signed')}
        </Badge>
      );
    case 'sent':
      return (
        <Badge variant="neutral" size="sm" shape="pill" tone="outline">
          {translate('Not signed by both parties')}
        </Badge>
      );
    case 'none':
      return (
        <Badge variant="neutral" size="sm" shape="pill" tone="outline">
          {translate('No contract')}
        </Badge>
      );
    default:
      return (
        <span className="text-quaternary">{translate('Not required')}</span>
      );
  }
};

const renderDate = (value?: string | null) =>
  value ? formatDate(value) : renderFieldOrDash(value);

const getColumns = (): Column<ExpertContractRow>[] => [
  {
    title: translate('Expert'),
    render: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-primary">
          {row.user_full_name || row.user_email}
        </span>
        {row.user_full_name && row.user_email ? (
          <span className="text-quaternary">{row.user_email}</span>
        ) : null}
      </div>
    ),
  },
  {
    title: translate('Round'),
    render: ({ row }) => renderFieldOrDash(row.round_name),
  },
  {
    title: translate('Named as'),
    render: ({ row }) =>
      row.assignments.length ? (
        <span>{row.assignments.map(describeAssignment).join(', ')}</span>
      ) : (
        <span className="text-quaternary">{translate('Nothing yet')}</span>
      ),
  },
  {
    title: translate('Contract'),
    render: ({ row }) => (
      <span className="inline-flex items-center gap-2">
        <ContractStateBadge row={row} />
        {row.contract_uuid && !row.contract_round_uuid ? (
          <span className="text-quaternary">{translate('Whole call')}</span>
        ) : null}
      </span>
    ),
  },
  {
    title: translate('Signed by the expert'),
    render: ({ row }) => renderDate(row.expert_signed_on),
  },
  {
    title: translate('Signed by the call office'),
    render: ({ row }) => renderDate(row.ju_signed_on),
  },
];

const RecordSignatureAction: FC<{
  row: ExpertContractRow;
  call: Call;
  refetch(): void;
}> = ({ row, call, refetch }) => {
  const { openDialog } = useModal();
  const open = useCallback(() => {
    if (row.contract_uuid) {
      openDialog(RecordSignatureDialog, { resolve: { row, refetch } });
      return;
    }
    // No contract covers the round yet: record one for it.
    openDialog(ExpertContractFormDialog, {
      resolve: {
        call,
        refetch,
        initial: {
          user: {
            uuid: row.user_uuid,
            full_name: row.user_full_name,
            email: row.user_email,
          },
          round: row.round_uuid,
        },
      },
      size: 'md',
    });
  }, [row, call, refetch, openDialog]);
  return (
    <ActionsMenu>
      <ActionItem
        title={translate('Record signature')}
        action={open}
        iconNode={<SignatureIcon weight="bold" />}
      />
    </ActionsMenu>
  );
};

interface ExpertsTableProps {
  call: Call;
  roundUuid?: string;
  isReadOnly?: boolean;
  /** Called after a contract or signature is recorded here. */
  onChange(): void;
  /** Bumped by the section when contracts change elsewhere. */
  version: number;
}

/**
 * Every expert named on the call, one row per round: what they were named
 * for, the contract covering it with each party's signature, and whether
 * their assignments still wait for it.
 */
export const ExpertsTable: FC<ExpertsTableProps> = ({
  call,
  roundUuid,
  isReadOnly,
  onChange,
  version,
}) => {
  const [waitingOnly, setWaitingOnly] = useState(false);
  const filter = useMemo(
    () => ({ round_uuid: roundUuid, waitingOnly, version }),
    [roundUuid, waitingOnly, version],
  );
  const fetchData = useCallback(
    async (request) => {
      const { data } = await proposalExpertContractsExpertsList({
        query: {
          call_uuid: call.uuid,
          ...(request.filter?.round_uuid
            ? { round_uuid: request.filter.round_uuid }
            : {}),
        },
      });
      const rows = request.filter?.waitingOnly
        ? data.filter((row) => row.pending)
        : data;
      return createClientPaginatedFetcher(withRowKey(rows))(request);
    },
    [call.uuid],
  );
  const table = useTable({ table: EXPERTS_TABLE, fetchData, filter });
  const columns = useMemo(getColumns, []);
  const refetch = useCallback(() => {
    table.fetch();
    onChange();
  }, [table.fetch, onChange]);

  return (
    <Table<ExpertContractRow>
      {...table}
      columns={columns}
      title={translate('Experts')}
      subtitle={translate(
        'Everyone named on the call, per round, and the contract covering it. While the call requires contracts, an expert waits until both the expert and the call office have signed. To see one round only, set the round filter of the Expert contracts table.',
      )}
      verboseName={translate('experts')}
      placeholderHasRetry={false}
      tableActions={
        <Switch
          checked={waitingOnly}
          onCheckedChange={setWaitingOnly}
          size="sm"
          label={translate('Waiting only')}
        />
      }
      rowActions={({ row }) =>
        isReadOnly ? (
          <ActionsDropdown disabled tooltip={getCallReadOnlyReason(call)} />
        ) : (
          <RecordSignatureAction row={row} call={call} refetch={refetch} />
        )
      }
    />
  );
};
