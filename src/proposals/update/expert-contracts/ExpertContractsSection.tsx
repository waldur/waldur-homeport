import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useMemo, useState } from 'react';
import { ExpertContract, proposalExpertContractsList } from 'waldur-js-client';

import { AlertItem, Badge } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { formatDate } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { canUpdateCall, getCallReadOnlyReason } from '@/proposals/utils';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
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
import { useUser } from '@/workspace/hooks';

import { CALL_EXPERTS_QUERY_KEY } from '../../team/WaitingForContract';

import {
  ExpertContractDeleteAction,
  ExpertContractEditAction,
} from './ExpertContractActions';
import { ExpertsTable } from './ExpertsTable';

const ExpertContractFormDialog = lazyComponent(() =>
  import('./ExpertContractFormDialog').then((module) => ({
    default: module.ExpertContractFormDialog,
  })),
);

const CONTRACTS_TABLE = 'ExpertContracts';

const Expert: FC<{ name?: string; email?: string }> = ({ name, email }) => (
  <div className="flex flex-col">
    <span className="text-primary">{name || email}</span>
    {name && email ? <span className="text-quaternary">{email}</span> : null}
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
    title: translate('Signed by the expert'),
    render: ({ row }) =>
      row.expert_signed_on
        ? formatDate(row.expert_signed_on)
        : renderFieldOrDash(row.expert_signed_on),
  },
  {
    title: translate('Signed by the call office'),
    render: ({ row }) =>
      row.ju_signed_on
        ? formatDate(row.ju_signed_on)
        : renderFieldOrDash(row.ju_signed_on),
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

interface ExpertContractsSectionProps {
  call: Call;
  isReadOnly?: boolean;
}

/**
 * The experts' contracts of a call -- for one round, or for the whole call
 * -- and every expert named on it, per round, with the contract covering
 * them. While the call requires contracts, what an expert was named for
 * waits until both parties have signed the contract covering it.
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

  // The experts follow the round picked for the contracts; a change in
  // either table reloads the other, and the team's waiting badges.
  const [version, setVersion] = useState(0);
  const queryClient = useQueryClient();
  const refetchAll = useCallback(() => {
    contractsTable.fetch();
    setVersion((value) => value + 1);
    queryClient.invalidateQueries({ queryKey: [CALL_EXPERTS_QUERY_KEY] });
  }, [contractsTable.fetch, queryClient]);
  const onExpertsChange = useCallback(() => {
    contractsTable.fetch();
    queryClient.invalidateQueries({ queryKey: [CALL_EXPERTS_QUERY_KEY] });
  }, [contractsTable.fetch, queryClient]);

  const contractColumns = useMemo(getContractColumns, []);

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
            'Contracts can be recorded ahead. Turn on "Experts need a signed contract" in General configuration, under Panel and experts, to give experts access only once both parties have signed.',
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
      <ExpertsTable
        call={call}
        roundUuid={formFilters?.round_uuid}
        isReadOnly={isReadOnly}
        onChange={onExpertsChange}
        version={version}
      />
    </div>
  );
};
