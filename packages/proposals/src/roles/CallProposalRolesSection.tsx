import { InfoIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { FC, Fragment, useCallback, useMemo } from 'react';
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
  ExpandableContainer,
  renderFieldOrDash,
  Table,
  useTable,
} from 'waldur-table';
import {
  Badge,
  BadgeVariant,
  BaseButton,
  formatBooleanValue,
  LinkButton,
  PropertyItem,
  useModal,
} from 'waldur-ui';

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

/**
 * One state per role, once the steps are read: unused first, since staffing
 * a role no step asks for does not matter; why, in the badge's tooltip.
 */
const roleStatus = (
  row: CallProposalRole,
  used: ReturnType<typeof rolesUsedBySteps> | null,
): { label: string; variant: BadgeVariant; hint?: string } | null => {
  if (!used) {
    return null;
  }
  if (!isRoleUsed(used, row)) {
    return {
      label: translate('Not used'),
      variant: 'warning',
      hint: translate(
        'No enabled step assigns this role or is worked on by its holders, so proposals do not ask for them. Name it in a step, or delete it.',
      ),
    };
  }
  if (row.holders_warning) {
    return {
      label: translate('Not enough people'),
      variant: 'warning',
      hint: row.holders_warning,
    };
  }
  return { label: translate('Ready'), variant: 'success' };
};

const RoleDetails: FC<{
  row: CallProposalRole;
  uses?: Array<{ field: RoleUseField; steps: CallWorkflowStep[] }>;
  onOpenStep?: CallProposalRolesSectionProps['onOpenStep'];
}> = ({ row, uses, onOpenStep }) => (
  <ExpandableContainer asTable>
    <PropertyItem
      label={translate('Has a lead')}
      value={formatBooleanValue(row.allows_lead ?? false)}
    />
    {uses?.map(({ field, steps }) => (
      <PropertyItem
        key={field}
        label={roleUseLabel(field)}
        value={
          <span>
            {steps.map((step, index) => {
              const name =
                step.is_enabled === false
                  ? translate('{step} (disabled)', { step: stepName(step) })
                  : stepName(step);
              return (
                <Fragment key={step.uuid}>
                  {onOpenStep ? (
                    <LinkButton onClick={() => onOpenStep(step, field)}>
                      {name}
                    </LinkButton>
                  ) : (
                    name
                  )}
                  {index < steps.length - 1 && ', '}
                </Fragment>
              );
            })}
          </span>
        }
      />
    ))}
  </ExpandableContainer>
);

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
      render: ({ row }) => row.name,
    },
    {
      title: translate('Status'),
      render: ({ row }) => {
        const status = roleStatus(row, used);
        if (!status) {
          return renderFieldOrDash(null);
        }
        return (
          <Badge
            as={status.hint ? 'button' : undefined}
            variant={status.variant}
            rightIcon={status.hint ? <InfoIcon weight="bold" /> : undefined}
            shape="pill"
            tone="outline"
            tooltip={status.hint}
          >
            {status.label}
          </Badge>
        );
      },
    },
    {
      title: translate('Staffing'),
      render: ({ row }) =>
        row.eligible_count === null || row.eligible_count === undefined
          ? renderFieldOrDash(null)
          : translate('{count} may hold it', { count: row.eligible_count }),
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
      render: ({ row }) => renderFieldOrDash(row.description),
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
      expandableRow={({ row }) => (
        <RoleDetails
          row={row}
          uses={showUsedBy && steps ? stepsUsingRole(steps, row) : undefined}
          onOpenStep={isReadOnly ? undefined : onOpenStep}
        />
      )}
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
