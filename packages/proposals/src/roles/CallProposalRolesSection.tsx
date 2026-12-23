import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC, useCallback, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallProposalRole,
  CallWorkflowStep,
  proposalProtectedCallsProposalRolesList,
} from 'waldur-js-client';
import type { ProtectedCall as Call } from 'waldur-js-client';
import {
  ActionsDropdown,
  Column,
  createFetcher,
  renderFieldOrDash,
  Table,
  useTable,
} from 'waldur-table';
import { Badge, BaseButton, useModal } from 'waldur-ui';

import { getCallReadOnlyReason } from '../configuration/callReadOnly';
import { stepName } from '../workflow/constants';

import {
  eligibilityLabel,
  holdersLabel,
  isRoleUsed,
  roleUseLabel,
  RoleUseField,
  rolesUsedBySteps,
  stepsUsingRole,
} from './constants';
import {
  ProposalRoleDeleteAction,
  ProposalRoleEditAction,
} from './ProposalRoleActions';
import { ProposalRoleFormDialog } from './ProposalRoleFormDialog';
import { useCallStepsNamingRoles } from './queries';
import { StaffingWarning } from './StaffingWarning';

interface CallProposalRolesSectionProps {
  call: Call;
  isReadOnly?: boolean;
  /** Adds a column naming the steps that use each role. */
  showUsedBy?: boolean;
  /** Opens a step's settings at the setting naming the role. */
  onOpenStep?(step: CallWorkflowStep, field: RoleUseField): void;
  /** After a role is added, changed or deleted. */
  onChanged?(): void;
}

const UsedBy: FC<{
  uses: Array<{ field: RoleUseField; steps: CallWorkflowStep[] }>;
  onOpenStep?: CallProposalRolesSectionProps['onOpenStep'];
}> = ({ uses, onOpenStep }) => {
  if (!uses.length) {
    return renderFieldOrDash(null);
  }
  return (
    <dl className="m-0 flex flex-col gap-1 py-2">
      {uses.map(({ field, steps }) => (
        <div key={field} className="flex flex-wrap items-baseline gap-x-1.5">
          <dt className="font-normal text-quaternary">{roleUseLabel(field)}</dt>
          {steps.map((step, index) => (
            <dd key={step.uuid} className="m-0">
              {onOpenStep ? (
                <button
                  type="button"
                  className="text-sm font-semibold text-brand"
                  onClick={() => onOpenStep(step, field)}
                >
                  {stepName(step)}
                </button>
              ) : (
                <span className="text-primary">{stepName(step)}</span>
              )}
              {step.is_enabled === false && (
                <Badge
                  variant="neutral"
                  size="sm"
                  shape="pill"
                  tone="outline"
                  className="ms-1"
                >
                  {translate('Disabled')}
                </Badge>
              )}
              {index < steps.length - 1 && ','}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
};

/**
 * The evaluator roles a call gives on each of its proposals, such as a lead
 * and a second rapporteur. An assignment step picks their holders; a step
 * can also be completed by the holders of one.
 */
export const CallProposalRolesSection: FC<CallProposalRolesSectionProps> = ({
  call,
  isReadOnly,
  showUsedBy,
  onOpenStep,
  onChanged,
}) => {
  const tableProps = useTable({
    table: 'CallProposalRoles',
    fetchData: createFetcher(proposalProtectedCallsProposalRolesList, {
      path: { uuid: call.uuid },
    }),
  });

  // A role no enabled step assigns or works with asks nobody for holders.
  const { data: steps, refetch: refetchSteps } = useCallStepsNamingRoles(
    call.uuid,
  );
  const used = useMemo(() => (steps ? rolesUsedBySteps(steps) : null), [steps]);

  // The steps may have changed elsewhere too: Refresh, and a delete refused
  // for a step using the role, read them again with the roles.
  const { fetch } = tableProps;
  const refresh = useCallback(
    (force?: boolean) => {
      if (force) void refetchSteps();
      return fetch(force);
    },
    [fetch, refetchSteps],
  );
  const refetch = useCallback(() => {
    onChanged?.();
    void refetchSteps();
    return fetch();
  }, [fetch, refetchSteps, onChanged]);

  const { openDialog } = useModal();
  const openAddDialog = useCallback(
    () =>
      openDialog(ProposalRoleFormDialog, {
        resolve: { call, refetch },
        size: 'lg',
      }),
    [openDialog, call, refetch],
  );

  const columns: Column<CallProposalRole>[] = [
    {
      title: translate('Role'),
      render: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <span className="text-primary">{row.name}</span>
          {row.allows_lead && (
            <Badge variant="primary" size="sm" shape="pill" tone="outline">
              {translate('Has a lead')}
            </Badge>
          )}
          {used && !isRoleUsed(used, row) && (
            <Badge
              variant="warning"
              size="sm"
              shape="pill"
              tone="outline"
              title={translate(
                'No enabled step assigns this role or is worked on by its holders, so proposals do not ask for them. Name it in a step, or delete it.',
              )}
            >
              {translate('Not used by any enabled step')}
            </Badge>
          )}
        </div>
      ),
    },
    ...(showUsedBy
      ? [
          {
            title: translate('Used by'),
            className: 'min-w-[420px]',
            render: ({ row }) => (
              <UsedBy
                uses={steps ? stepsUsingRole(steps, row) : []}
                onOpenStep={isReadOnly ? undefined : onOpenStep}
              />
            ),
          } as Column<CallProposalRole>,
        ]
      : []),
    {
      title: translate('Staffing'),
      render: ({ row }) =>
        row.holders_warning ? (
          <StaffingWarning warning={row.holders_warning} />
        ) : row.eligible_count === null || row.eligible_count === undefined ? (
          renderFieldOrDash(null)
        ) : (
          translate('{count} may hold it', { count: row.eligible_count })
        ),
    },
    {
      title: translate('Who may hold it'),
      render: ({ row }) => eligibilityLabel(row.eligible_from),
    },
    {
      title: translate('Holders per proposal'),
      render: ({ row }) => holdersLabel(row),
    },
    {
      title: translate('Description'),
      render: ({ row }) =>
        row.description ? (
          <span className="text-quaternary">{row.description}</span>
        ) : (
          renderFieldOrDash(null)
        ),
    },
  ];

  return (
    <Table<CallProposalRole>
      {...tableProps}
      fetch={refresh}
      columns={columns}
      title={translate('Evaluator roles')}
      verboseName={translate('evaluator roles')}
      tableActions={
        <BaseButton
          onClick={openAddDialog}
          label={translate('Add')}
          iconNode={<PlusCircleIcon weight="bold" />}
          variant="primary"
          disabled={isReadOnly}
          tooltip={isReadOnly ? getCallReadOnlyReason(call) : undefined}
          size="lg"
        />
      }
      rowActions={({ row }) =>
        isReadOnly ? (
          <ActionsDropdown disabled tooltip={getCallReadOnlyReason(call)} />
        ) : (
          <ActionsDropdown
            row={row}
            refetch={refetch}
            actions={[
              ({ row, refetch }) => (
                <ProposalRoleEditAction
                  row={row}
                  call={call}
                  refetch={refetch}
                />
              ),
              ({ row, refetch }) => (
                <ProposalRoleDeleteAction
                  row={row}
                  call={call}
                  refetch={refetch}
                />
              ),
            ]}
          />
        )
      }
    />
  );
};
