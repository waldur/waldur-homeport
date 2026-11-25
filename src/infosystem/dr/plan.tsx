import {
  ArrowDownIcon,
  ArrowUpIcon,
  LockSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  SignpostIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import classNames from 'classnames';
import { FC, useMemo } from 'react';
import {
  DrPolicy,
  Infosystem,
  infosystemDrGatesPartialUpdate,
  infosystemDrGatesReorder,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BadgeVariant,
  BaseButton,
  HelpIcon,
  PropertyCard,
  PropertyItem,
  Tabs,
  TabsList,
  TabsTrigger,
} from 'waldur-ui';

import { ScrollRegion } from '@/core/diagram/ScrollRegion';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useUrlTab } from '@/navigation/useUrlTab';
import { propVal } from '@/property/propertyFields';
import {
  DISABLED_STEP_ROW_CLASS,
  DisabledStepBadge,
} from '@/proposals/workflow/StepGroupHeader';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useNotify } from '@/store/notify';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  formatWaitsForApprovals,
  formatWaitsForConfirmations,
} from '../plural';

import {
  DeleteGateAction,
  describeGateRequirement,
  GateDialog,
  getGateKindLabel,
  getRoleLabel,
  secretNamesOf,
  useGates,
} from './gates';
import { DR_QUERY_KEY } from './labels';
import { formatSeconds } from './progress';
import {
  DrPlan,
  DrPlanFinding,
  DrPlanGateRow,
  DrPlanOperation,
  DrPlanRow,
  PlanGate,
  useDrPlan,
} from './queries';

const OPERATION_TABS: { key: DrPlanOperation }[] = [
  { key: 'recover' },
  { key: 'validate' },
  { key: 'failback' },
];

const getOperationTitle = (operation: DrPlanOperation) =>
  ({
    recover: translate('Recovery'),
    validate: translate('Validation'),
    failback: translate('Failback'),
  })[operation];

const getOperationHint = (operation: DrPlanOperation) =>
  ({
    recover: translate('Bring the infosystem up on the target from a package.'),
    validate: translate(
      'Restore a package on the target to prove it works, then tear it down.',
    ),
    failback: translate(
      'Move the recovered infosystem back to where it ran before.',
    ),
  })[operation];

const getStageLabel = (stage: string) =>
  ({
    freeze: translate('Freeze'),
    capture: translate('Capture'),
    transfer: translate('Transfer'),
    restore: translate('Restore'),
    boot: translate('Boot'),
    checks: translate('Checks'),
    switchover: translate('Switchover'),
    handover: translate('Handover'),
    teardown: translate('Teardown'),
    decommission: translate('Decommission'),
  })[stage] ?? stage;

const FINDING_VARIANTS = {
  error: 'error',
  warning: 'warning',
  info: 'info',
} as const;

const isGateRow = (row: DrPlanRow): row is DrPlanGateRow => row.type === 'gate';

const isGateEnabled = (gate: PlanGate) => gate.is_enabled !== false;

const getKindLabel = (row: DrPlanRow) => {
  if (!isGateRow(row)) return translate('System step');
  return (
    {
      approval: translate('Approval gate'),
      secret: translate('Secret gate'),
      manual: translate('Manual gate'),
    }[row.gate.kind] ?? getGateKindLabel(row.gate.kind)
  );
};

const getResponsibleLabel = (row: DrPlanRow) => {
  if (!isGateRow(row)) return translate('DR service');
  const gate = row.gate;
  if (gate.kind === 'approval') return translate('DR approvers');
  if (gate.kind === 'secret') return translate('Secret custodians');
  return gate.owner_role
    ? getRoleLabel(gate.owner_role)
    : translate('Infosystem managers');
};

/** How the operation goes on past the row. */
const getTransitionLabel = (row: DrPlanRow) => {
  if (!isGateRow(row)) return translate('Automatic');
  const gate = row.gate;
  if (gate.kind === 'approval') {
    return formatWaitsForApprovals(gate.approvals_required ?? 1);
  }
  if (gate.kind === 'secret') {
    return formatWaitsForConfirmations(
      (gate.confirmations_required ?? 1) *
        Math.max(1, secretNamesOf(gate).length),
    );
  }
  return translate('Waits for a person');
};

const getWhoMayAct = (gate: PlanGate) => {
  if (gate.kind === 'approval') {
    return translate(
      'DR approvers of the infosystem; never the one who asked for the operation.',
    );
  }
  if (gate.kind === 'secret') {
    return translate('Custodians of {secrets}.', {
      secrets: secretNamesOf(gate).join(', '),
    });
  }
  return gate.owner_role
    ? translate('Holders of {role}.', { role: getRoleLabel(gate.owner_role) })
    : translate('Managers of the infosystem.');
};

/** The row's step or gate, with what sets it apart. */
const StepCell: FC<{ row: DrPlanRow }> = ({ row }) => {
  if (!isGateRow(row)) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium text-primary">{row.title}</span>
        <Badge
          variant="neutral"
          size="sm"
          leftIcon={<LockSimpleIcon weight="bold" />}
          rightIcon={
            <HelpIcon
              size={14}
              label={translate(
                'The steps follow the components and their boot levels: change those to change the steps.',
              )}
            />
          }
          shape="pill"
          tone="outline"
        >
          {translate('Generated from the manifest')}
        </Badge>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <SignpostIcon weight="bold" className="text-warning" aria-hidden />
      <span className="font-medium text-primary">{row.gate.title}</span>
      {!isGateEnabled(row.gate) && <DisabledStepBadge />}
    </div>
  );
};

const PlanExpandableRow: FC<{ row: DrPlanRow }> = ({ row }) =>
  isGateRow(row) ? (
    <ExpandableContainer asTable>
      <PropertyItem
        label={translate('Instructions')}
        value={propVal.richText(row.gate.instructions, {
          format: 'markdown',
        })}
      />
      <PropertyItem
        label={translate('Clears when')}
        value={describeGateRequirement(row.gate)}
      />
      <PropertyItem
        label={translate('Who may act')}
        value={getWhoMayAct(row.gate)}
      />
    </ExpandableContainer>
  ) : (
    <ExpandableContainer asTable>
      <PropertyItem
        label={translate('Components')}
        value={propVal.list(row.components)}
      />
    </ExpandableContainer>
  );

const ToggleGateAction: FC<{ gate: PlanGate; refetch(): void }> = ({
  gate,
  refetch,
}) => {
  const enabled = isGateEnabled(gate);
  const toggle = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemDrGatesPartialUpdate({
        path: { uuid: gate.uuid },
        body: { is_enabled: !enabled } as any,
      }),
    successMessage: enabled
      ? translate('The gate has been disabled.')
      : translate('The gate has been enabled.'),
    errorMessage: translate('Unable to update the gate.'),
    closeModal: false,
    refetch,
  });
  return (
    <ActionItem
      title={enabled ? translate('Disable') : translate('Enable')}
      action={() => toggle.mutate()}
      disabled={toggle.isPending}
    />
  );
};

/** The gates standing at the same insert point as `gate`, in run order. */
const slotSiblings = (rows: DrPlanRow[], gate: PlanGate) =>
  rows
    .filter(isGateRow)
    .map((row) => row.gate)
    .filter(
      (item) =>
        item.position === gate.position &&
        (item.level ?? null) === (gate.level ?? null),
    );

/** Findings of the plan over the table, the gravest first. */
const PlanFindings: FC<{ findings: DrPlanFinding[] }> = ({ findings }) => {
  if (!findings.length) return null;
  const rank = { error: 0, warning: 1, info: 2 };
  const sorted = [...findings].sort(
    (a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3),
  );
  return (
    <div className="mb-5 flex flex-col gap-2" data-testid="dr-plan-findings">
      {sorted.map((finding, index) => (
        <AlertItem
          key={`${finding.code}-${finding.gate}-${index}`}
          variant={FINDING_VARIANTS[finding.severity] ?? 'info'}
          type="floating"
          className="bg-primary"
          data-testid="dr-plan-finding"
          data-code={finding.code}
          title={finding.message}
        />
      ))}
    </div>
  );
};

/** "Estimated 36m of 8h RTO": within it, over it, or with none set. */
const PlanEstimate: FC<{ plan: DrPlan }> = ({ plan }) => {
  if (plan.total_seconds === null || plan.total_seconds === undefined) {
    return (
      <Badge variant="neutral" data-testid="dr-plan-estimate" data-state="none">
        {translate('No estimate yet')}
      </Badge>
    );
  }
  const estimate = formatSeconds(plan.total_seconds) || '0s';
  const variant: BadgeVariant = !plan.rto_seconds
    ? 'neutral'
    : plan.total_seconds <= plan.rto_seconds
      ? 'success'
      : 'danger';
  return (
    <Badge
      variant={variant}
      data-testid="dr-plan-estimate"
      data-state={variant}
    >
      {plan.rto_seconds
        ? translate('Estimated {estimate} of {rto} RTO', {
            estimate,
            rto: formatSeconds(plan.rto_seconds),
          })
        : translate('Estimated {estimate}, no RTO set', { estimate })}
    </Badge>
  );
};

interface PreviewStage {
  stage: string;
  rows: DrPlanRow[];
  seconds: number | null;
}

/** Consecutive rows of one stage, the disabled gates left out. */
const groupStages = (rows: DrPlanRow[]): PreviewStage[] => {
  const stages: PreviewStage[] = [];
  for (const row of rows) {
    if (isGateRow(row) && !isGateEnabled(row.gate)) continue;
    let last = stages[stages.length - 1];
    if (!last || last.stage !== row.stage) {
      last = { stage: row.stage, rows: [], seconds: null };
      stages.push(last);
    }
    last.rows.push(row);
    if (!isGateRow(row) && row.estimate_seconds !== null) {
      last.seconds = (last.seconds ?? 0) + row.estimate_seconds;
    }
  }
  return stages;
};

/** The operation's stages left to right, its steps and gates as chips. */
const PlanSequencePreview: FC<{ plan: DrPlan }> = ({ plan }) => {
  const stages = useMemo(() => groupStages(plan.rows), [plan.rows]);
  if (!stages.length) return null;
  return (
    <PropertyCard
      bordered
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {translate('Preview sequence')}
          <HelpIcon
            label={translate(
              'The enabled steps and gates in the order the operation runs them. The estimate counts the steps; time waited at the gates is not in it.',
            )}
            size={20}
          />
          <PlanEstimate plan={plan} />
        </span>
      }
    >
      <ScrollRegion
        className="overflow-x-auto pt-4 pb-1.5"
        label={translate('Step sequence')}
      >
        <ol
          className="m-0 flex list-none gap-3 p-0"
          data-testid="dr-plan-sequence"
        >
          {stages.map((stage, index) => (
            <li
              key={`${stage.stage}-${index}`}
              className="flex min-w-40 flex-1 flex-col gap-2 rounded-md border border-secondary bg-secondary p-3"
              data-testid="dr-plan-sequence-stage"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-primary">
                  {getStageLabel(stage.stage)}
                </span>
                <span className="text-xs text-quaternary">
                  {stage.seconds !== null
                    ? translate('≈ {estimate}', {
                        estimate: formatSeconds(stage.seconds),
                      })
                    : null}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {stage.rows.map((row) =>
                  isGateRow(row) ? (
                    <Badge
                      key={row.key}
                      variant="warning"
                      size="sm"
                      leftIcon={<SignpostIcon weight="bold" />}
                      data-testid="dr-plan-sequence-gate"
                    >
                      {row.gate.title}
                    </Badge>
                  ) : (
                    <Badge
                      key={row.key}
                      variant="neutral"
                      size="sm"
                      data-testid="dr-plan-sequence-step"
                    >
                      {row.title}
                    </Badge>
                  ),
                )}
              </div>
            </li>
          ))}
        </ol>
      </ScrollRegion>
    </PropertyCard>
  );
};

const EMPTY_ROWS: DrPlanRow[] = [];

/**
 * The steps and gates of each DR operation, in run order, as the proposals
 * call editor shows a workflow: the steps come from the manifest and are
 * locked; a manager adds, configures, moves, disables and deletes the gates.
 */
export const StepsSettings: FC<{
  infosystem: Infosystem;
  policy?: DrPolicy;
  canManage: boolean;
}> = ({ infosystem, policy, canManage }) => {
  const queryClient = useQueryClient();
  const { openDialog } = useModal();
  const { showErrorResponse } = useNotify();
  const { activeKey, handleSelect } = useUrlTab(OPERATION_TABS, 'steps_tab');
  const operation = activeKey as DrPlanOperation;
  const plan = useDrPlan(infosystem.uuid, operation);
  const gates = useGates(infosystem.uuid);
  const rows = plan.data?.rows ?? EMPTY_ROWS;
  const tableProps = useRowsTable(
    `InfosystemDrPlan-${operation}`,
    rows,
    plan.data,
  );
  const refetch = () =>
    queryClient.invalidateQueries({ queryKey: [DR_QUERY_KEY] });

  /** Moves a gate one place among the gates of its insert point. */
  const move = async (gate: PlanGate, step: -1 | 1) => {
    const siblings = slotSiblings(rows, gate);
    const index = siblings.findIndex((item) => item.uuid === gate.uuid);
    const swap = siblings[index + step];
    if (!swap) return;
    const order = (gates.data || []).map((item) =>
      item.uuid === gate.uuid
        ? swap.uuid
        : item.uuid === swap.uuid
          ? gate.uuid
          : item.uuid,
    );
    try {
      await infosystemDrGatesReorder({
        body: { infosystem: infosystem.uuid, gates: order },
      });
      await refetch();
    } catch (error) {
      showErrorResponse(error, translate('Unable to reorder the gates.'));
    }
  };

  const columns: Column<DrPlanRow>[] = [
    {
      title: translate('Step'),
      ellipsis: false,
      render: ({ row }) => <StepCell row={row} />,
    },
    {
      title: translate('Kind'),
      render: ({ row }) => (
        <span className="text-quaternary">{getKindLabel(row)}</span>
      ),
    },
    {
      title: translate('Duration'),
      render: ({ row }) =>
        isGateRow(row)
          ? translate('Timeout {time}', {
              time: formatSeconds(row.gate.timeout_seconds),
            })
          : renderFieldOrDash(formatSeconds(row.estimate_seconds)),
    },
    {
      title: translate('Responsible'),
      render: ({ row }) => <>{getResponsibleLabel(row)}</>,
    },
    {
      title: translate('Transition'),
      render: ({ row }) => <>{getTransitionLabel(row)}</>,
    },
  ];

  const rowGroupHeader = ({ rowIndex }: { rowIndex: number }) => {
    const row = rows[rowIndex];
    if (!row || (rowIndex > 0 && rows[rowIndex - 1].stage === row.stage)) {
      return null;
    }
    return (
      <div
        className="step-group-header step-group-header--phase"
        data-testid="dr-plan-stage"
      >
        <span className="step-group-header__title">
          {getStageLabel(row.stage)}
        </span>
      </div>
    );
  };

  const data = plan.data;

  return (
    <div data-testid="dr-steps-settings">
      {plan.error && (
        <AlertItem
          variant="error"
          type="floating"
          className="mb-5 bg-primary"
          data-testid="dr-plan-error"
          title={translate('Unable to load the plan.')}
          actions={
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Try again')}
              onClick={() => plan.refetch()}
            />
          }
        />
      )}
      {data && <PlanFindings findings={data.findings} />}
      {data && !data.available && (
        <AlertItem
          variant="info"
          type="floating"
          className="mb-5 bg-primary"
          data-testid="dr-plan-unavailable"
          title={translate('{operation} cannot be requested yet.', {
            operation: getOperationTitle(operation),
          })}
          body={data.unavailable_reason}
        />
      )}
      <Table<DrPlanRow>
        {...tableProps}
        rowKey="key"
        nav={
          <Tabs value={operation} onValueChange={handleSelect}>
            <TabsList className="pt-3">
              {OPERATION_TABS.map(({ key }) => (
                <TabsTrigger key={key} value={key} hint={getOperationHint(key)}>
                  {getOperationTitle(key)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
        hasPagination={false}
        placeholderHasRetry={false}
        columns={columns}
        title={translate('Steps & settings')}
        verboseName={translate('steps')}
        emptyMessage={translate(
          'The plan has no step yet: add components to the infosystem.',
        )}
        tableActions={
          canManage ? (
            <BaseButton
              variant="primary"
              size="lg"
              label={translate('Add gate')}
              iconNode={<PlusIcon weight="bold" />}
              onClick={() =>
                openDialog(GateDialog, {
                  resolve: { infosystem, policy, operation },
                  size: 'lg',
                })
              }
            />
          ) : undefined
        }
        rowActions={
          canManage
            ? ({ row }) => {
                if (!isGateRow(row)) return null;
                const gate = row.gate;
                const siblings = slotSiblings(rows, gate);
                const index = siblings.findIndex(
                  (item) => item.uuid === gate.uuid,
                );
                return (
                  <ActionsDropdown row={row} refetch={refetch}>
                    <ActionItem
                      title={translate('Configure')}
                      iconNode={<PencilSimpleIcon weight="bold" />}
                      action={() =>
                        openDialog(GateDialog, {
                          resolve: { infosystem, policy, gate, operation },
                          size: 'lg',
                        })
                      }
                    />
                    <ActionItem
                      title={translate('Move up')}
                      iconNode={<ArrowUpIcon weight="bold" />}
                      action={() => move(gate, -1)}
                      disabled={index <= 0}
                      tooltip={
                        index <= 0
                          ? translate('First at its insert point.')
                          : undefined
                      }
                    />
                    <ActionItem
                      title={translate('Move down')}
                      iconNode={<ArrowDownIcon weight="bold" />}
                      action={() => move(gate, 1)}
                      disabled={index >= siblings.length - 1}
                      tooltip={
                        index >= siblings.length - 1
                          ? translate('Last at its insert point.')
                          : undefined
                      }
                    />
                    <ToggleGateAction gate={gate} refetch={refetch} />
                    <DeleteGateAction row={gate} refetch={refetch} />
                  </ActionsDropdown>
                );
              }
            : undefined
        }
        expandableRow={PlanExpandableRow}
        isRowExpandable={(row) => isGateRow(row) || row.components.length > 0}
        rowClass={({ row }) =>
          classNames(
            isGateRow(row) &&
              !isGateEnabled(row.gate) &&
              DISABLED_STEP_ROW_CLASS,
          )
        }
        rowGroupHeader={rowGroupHeader}
      />
      <p className="mt-2.5 mb-0 text-xs text-quaternary">
        {translate(
          'The steps come from the manifest: the components and their boot levels set them. Gates stop the operation until people clear them; a disabled gate is kept but not run. A change applies to operations requested from now on.',
        )}
      </p>
      {data && (
        <div className="mt-4">
          <PlanSequencePreview plan={data} />
        </div>
      )}
    </div>
  );
};
