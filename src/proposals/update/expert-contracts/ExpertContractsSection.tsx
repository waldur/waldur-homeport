import { FC, useCallback, useMemo } from 'react';
import {
  ExpertContract,
  proposalExpertContractsList,
  proposalExpertContractsUncontractedList,
  UncontractedGrant,
} from 'waldur-js-client';

import { AlertItem, Badge } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { formatDate } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { canUpdateCall, getCallReadOnlyReason } from '@/proposals/utils';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createClientPaginatedFetcher, createFetcher } from '@/table/api';
import {
  ProposalExpertContractsFilter,
  ProposalExpertContractsFilterFormId,
  selectProposalExpertContractsFilter,
} from '@/table/generated/ProposalExpertContractsFilter';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { RoleField } from '@/user/affiliations/RoleField';
import { useUser } from '@/workspace/hooks';

import {
  ExpertContractDeleteAction,
  ExpertContractEditAction,
} from './ExpertContractActions';

const ExpertContractFormDialog = lazyComponent(() =>
  import('./ExpertContractFormDialog').then((module) => ({
    default: module.ExpertContractFormDialog,
  })),
);

const CONTRACTS_TABLE = 'ExpertContracts';
const UNCONTRACTED_TABLE = 'ExpertContractsUncontracted';

const Expert: FC<{ name?: string; email?: string }> = ({ name, email }) => (
  <div className="flex flex-col">
    <span className="font-medium text-primary">{name || email}</span>
    {name && email ? (
      <span className="text-quaternary text-xs">{email}</span>
    ) : null}
  </div>
);

/** What a contract or a grant covers: one round, or every round. */
const coverageLabel = (roundName?: string | null) =>
  roundName || translate('Whole call');

const getContractColumns = (): Column<ExpertContract>[] => [
  {
    title: translate('Expert'),
    render: ({ row }) => (
      <Expert name={row.user_full_name} email={row.user_email} />
    ),
  },
  {
    title: translate('Covers'),
    render: ({ row }) => <span>{coverageLabel(row.round_name)}</span>,
  },
  {
    title: translate('Signed on'),
    render: ({ row }) =>
      row.signed_on ? (
        <span>{formatDate(row.signed_on)}</span>
      ) : (
        <Badge variant="warning" size="sm" shape="pill" tone="outline">
          {translate('Pending signature')}
        </Badge>
      ),
  },
  {
    title: translate('Reference'),
    render: ({ row }) => renderFieldOrDash(row.reference),
  },
  {
    title: translate('Access'),
    render: ({ row }) =>
      row.has_access ? (
        <Badge variant="success" size="sm" shape="pill" tone="outline">
          {translate('Yes')}
        </Badge>
      ) : (
        <span className="text-quaternary">{translate('No')}</span>
      ),
  },
];

/** A row key for a grant, which carries no UUID of its own. */
const withRowKey = (grants: UncontractedGrant[]) =>
  grants.map((grant) => ({
    ...grant,
    uuid: [grant.user_uuid, grant.role_name, grant.round_uuid ?? 'call'].join(
      '-',
    ),
  }));

const getUncontractedColumns = (): Column<UncontractedGrant>[] => [
  {
    title: translate('Expert'),
    render: ({ row }) => (
      <Expert name={row.user_full_name} email={row.user_email} />
    ),
  },
  {
    title: translate('Role'),
    render: ({ row }) => <RoleField row={row} />,
  },
  {
    title: translate('Where'),
    render: ({ row }) => <span>{coverageLabel(row.round_name)}</span>,
  },
];

interface ExpertContractsSectionProps {
  call: Call;
  isReadOnly?: boolean;
}

/**
 * The experts' contracts of a call -- for one round, or for the whole call
 * -- and the team roles held without a signed one. While the call requires
 * contracts, a panel member's or reviewer's role is granted only on a
 * signed contract covering where it is granted.
 */
export const ExpertContractsSection: FC<ExpertContractsSectionProps> = ({
  call,
  isReadOnly,
}) => {
  // The contracts and the uncontracted roles are read with UPDATE_CALL too.
  const canManage = canUpdateCall(useUser(), call);
  const values = useFilterValues(CONTRACTS_TABLE);
  const formFilters = useMemo(
    () => selectProposalExpertContractsFilter(values),
    [values],
  );
  const filter = useMemo(
    () => ({ call_uuid: call.uuid, ...formFilters }),
    [call.uuid, formFilters],
  );
  const contractsTable = useTable({
    table: CONTRACTS_TABLE,
    fetchData: createFetcher(proposalExpertContractsList),
    filter,
    queryField: 'query',
  });

  // The roles without a contract follow the round picked for the contracts.
  const uncontractedFilter = useMemo(
    () => ({ round_uuid: formFilters?.round_uuid }),
    [formFilters?.round_uuid],
  );
  const fetchUncontracted = useCallback(
    async (request) => {
      const { data } = await proposalExpertContractsUncontractedList({
        query: {
          call_uuid: call.uuid,
          ...(request.filter?.round_uuid
            ? { round_uuid: request.filter.round_uuid }
            : {}),
        },
      });
      return createClientPaginatedFetcher(withRowKey(data))(request);
    },
    [call.uuid],
  );
  const uncontractedTable = useTable({
    table: UNCONTRACTED_TABLE,
    fetchData: fetchUncontracted,
    filter: uncontractedFilter,
  });

  const refetchAll = useCallback(() => {
    contractsTable.fetch();
    uncontractedTable.fetch();
  }, [contractsTable.fetch, uncontractedTable.fetch]);

  const contractColumns = useMemo(getContractColumns, []);
  const uncontractedColumns = useMemo(getUncontractedColumns, []);

  if (!canManage) {
    return (
      <AlertItem
        type="floating"
        variant="info"
        title={translate(
          'Expert contracts are managed by those who can update the call.',
        )}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {!call.requires_expert_contract ? (
        <AlertItem
          type="floating"
          variant="info"
          title={translate('The call does not require expert contracts.')}
          body={translate(
            'Contracts can be recorded ahead. Turn on "Experts need a signed contract" in General configuration, under Panel and experts, to grant panel and reviewer roles only on a signed one.',
          )}
        />
      ) : null}
      <Table<ExpertContract>
        {...contractsTable}
        columns={contractColumns}
        title={translate('Expert contracts')}
        verboseName={translate('expert contracts')}
        hasQuery
        showPageSizeSelector
        filters={<ProposalExpertContractsFilter call={call} />}
        formId={ProposalExpertContractsFilterFormId}
        tableActions={
          <CreateModalButton
            dialog={ExpertContractFormDialog}
            resolve={{ call, refetch: refetchAll }}
            size="md"
            disabled={isReadOnly}
            tooltip={isReadOnly ? getCallReadOnlyReason(call) : undefined}
          />
        }
        rowActions={({ row }) =>
          isReadOnly ? (
            <ActionsDropdown disabled tooltip={getCallReadOnlyReason(call)} />
          ) : (
            <ActionsDropdown
              row={row}
              refetch={refetchAll}
              actions={[
                ({ row }) => (
                  <ExpertContractEditAction
                    row={row}
                    call={call}
                    refetch={refetchAll}
                  />
                ),
                ({ row }) => (
                  <ExpertContractDeleteAction
                    row={row}
                    call={call}
                    refetch={refetchAll}
                  />
                ),
              ]}
            />
          )
        }
      />
      <Table<UncontractedGrant>
        {...uncontractedTable}
        columns={uncontractedColumns}
        title={translate('Roles without a signed contract')}
        subtitle={translate(
          'Panel members and reviewers of the call or of its rounds whose contract for where they hold the role is not recorded as signed: granted before the call required contracts, or whose contract was unsigned or deleted since. To see one round only, set the round filter of the Expert contracts table.',
        )}
        verboseName={translate('roles without a signed contract')}
        placeholderHasRetry={false}
      />
    </div>
  );
};
