import {
  BookOpenTextIcon,
  CheckIcon,
  KeyIcon,
  LifebuoyIcon,
  SealCheckIcon,
  SignpostIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  DrGate,
  DrGateRun,
  DrOperation,
  DrPolicy,
  DrRecoveryGap,
  DrRecoveryPlan,
  DrRecoveryStage,
  Infosystem,
  infosystemDrOperationsGateApprove,
  infosystemDrOperationsGateComplete,
  infosystemDrOperationsGateConfirm,
  infosystemDrOperationsList,
  infosystemsDrOperation,
  infosystemsDrRecoveryPlanRetrieve,
  infosystemsListUsersList,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  HelpIcon,
  Progress,
  ProgressStep,
  ProgressSteps,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Tag,
} from 'waldur-ui';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { ENV } from '@/core/config';
import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SafeMarkdown } from '@/core/SafeMarkdown';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PermissionEnum } from '@/permissions/enums';

import {
  formatApproverCount,
  formatMoreApprovalsNeeded,
  formatMoreConfirmationsNeeded,
  formatPeopleCount,
} from '../plural';

import {
  describeGateRequirement,
  GateDialog,
  GatesTable,
  getGateKindLabel,
  GATE_POSITIONS,
  useGates,
} from './gates';
import { DR_QUERY_KEY, getStateLabel, STATE_VARIANTS } from './labels';
import { formatSeconds, isActive, POLL_INTERVAL } from './progress';
import { useActiveOperation, useDrPolicy } from './queries';

/** The recovery plan: what a recovery would do now, and how long it takes. */
export const useRecoveryPlan = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'recovery-plan', infosystemUuid],
    queryFn: () =>
      infosystemsDrRecoveryPlanRetrieve({
        path: { uuid: infosystemUuid },
      }).then((response) => response.data),
  });

/** The newest recovery of the infosystem, asked about again while it runs. */
export const useLatestRecovery = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'latest-recovery', infosystemUuid],
    queryFn: () =>
      infosystemDrOperationsList({
        query: {
          infosystem_uuid: infosystemUuid,
          operation: ['recover'],
          page_size: 1,
        },
      }).then((response) => response.data[0] || null),
    refetchInterval: (query) =>
      query.state.data && isActive(query.state.data) ? POLL_INTERVAL : false,
  });

/** Does a role grant approving the gates of a recovery? */
const grantsApproval = (roleName: string) =>
  Boolean(
    ENV.roles
      .find((role) => role.name === roleName)
      ?.permissions?.includes(PermissionEnum.APPROVE_DR_GATE),
  );

/**
 * The people of the team who may approve a gate: whoever holds a role that
 * grants it, an organization's clone of the DR approver role included.
 */
export const useApprovers = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'approvers', infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemsListUsersList({
          path: { uuid: infosystemUuid },
          query: { page, page_size: MAX_PAGE_SIZE },
        }),
      ).then(
        (rows) =>
          new Set(
            rows
              .filter((row) => grantsApproval(row.role_name))
              .map((row) => row.user_uuid),
          ),
      ),
  });

const getBasisLabel = (basis: string) =>
  ({
    'measured-validation': translate('Measured in the last validation.'),
    'measured-backup': translate('Measured in the last backup.'),
    descriptor: translate("From the target's published throughput."),
    default: translate('A default assumption: nothing measured it yet.'),
  })[basis] ?? basis;

const getGapLabel = (kind: string) =>
  ({
    'secret-without-source': translate('Secret without a custodian'),
    'component-without-checks': translate('Components without checks'),
    'single-point-of-failure': translate('Single point of failure'),
    'no-target-profile': translate('No target profile'),
    'no-package': translate('No package'),
    'no-approvers': translate('Not enough DR approvers'),
  })[kind] ?? kind;

/** "≈ 1h 12m of 8h RTO", green within it, red over it, plain without one. */
export const EstimateBadge: FC<{ plan: DrRecoveryPlan }> = ({ plan }) => {
  const estimate = formatSeconds(plan.estimate_seconds) || '0s';
  const variant =
    plan.within_rto === true
      ? 'success'
      : plan.within_rto === false
        ? 'danger'
        : 'neutral';
  return (
    <Badge
      variant={variant}
      data-testid="recovery-estimate"
      data-state={variant}
    >
      {plan.rto_seconds
        ? translate('≈ {estimate} of {rto} RTO', {
            estimate,
            rto: formatSeconds(plan.rto_seconds),
          })
        : translate('≈ {estimate}, no RTO set', { estimate })}
    </Badge>
  );
};

const StageEstimate: FC<{ stage: DrRecoveryStage }> = ({ stage }) => {
  const estimate = formatSeconds(stage.estimate_seconds) || '0s';
  return (
    <span className="inline-flex items-center gap-1">
      {stage.kind === 'gate'
        ? translate('waits for people, ≈ {estimate}', { estimate })
        : translate('≈ {estimate}', { estimate })}
      <HelpIcon label={getBasisLabel(stage.basis)} size={14} />
    </span>
  );
};

/** The plan's stages across, gates set apart from the work around them. */
export const PlanSteps: FC<{ plan: DrRecoveryPlan }> = ({ plan }) => {
  const steps: ProgressStep[] = plan.stages.map((stage) => ({
    key: stage.key,
    label: stage.title,
    description: [
      stage.components.length > 0 && stage.kind !== 'gate'
        ? stage.components.join(', ')
        : null,
      <StageEstimate stage={stage} key="estimate" />,
    ].filter(Boolean),
    completed: false,
    // A plan has no current stage.
    disabled: true,
    icon:
      stage.kind === 'gate' ? <SignpostIcon size={14} weight="bold" /> : null,
    variant: stage.kind === 'gate' ? 'warning' : undefined,
    labelClass: stage.kind === 'gate' ? 'text-warning' : undefined,
  }));
  return (
    <div data-testid="recovery-plan-steps" className="overflow-x-auto">
      <ProgressSteps
        steps={steps}
        bgClass="bg-transparent"
        className="min-w-160"
      />
    </div>
  );
};

/** The gaps of the plan, each with where it is fixed. */
const GapList: FC<{
  gaps: DrRecoveryGap[];
  infosystem: Infosystem;
  policy?: DrPolicy;
  canManage: boolean;
}> = ({ gaps, infosystem, policy, canManage }) => {
  const { openDialog } = useModal();
  const fixOf = (gap: DrRecoveryGap) => {
    switch (gap.kind as string) {
      case 'secret-without-source':
        return canManage ? (
          <BaseButton
            variant="tertiary"
            size="sm"
            label={translate('Add a secret gate')}
            onClick={() =>
              openDialog(GateDialog, {
                resolve: {
                  infosystem,
                  policy,
                  preset: {
                    kind: 'secret',
                    title: gap.subject,
                    position: 'after-restore',
                    secret_names: [gap.subject] as any,
                  },
                },
                size: 'lg',
              })
            }
          />
        ) : null;
      case 'single-point-of-failure':
        return (
          <Link
            state="infosystem.topology"
            params={{ infosystem_uuid: infosystem.uuid }}
          >
            {translate('Open the topology')}
          </Link>
        );
      case 'no-target-profile':
        return (
          <Link
            state="infosystem.dr"
            params={{ infosystem_uuid: infosystem.uuid, tab: 'protection' }}
          >
            {translate('Choose a profile on the Protection tab')}
          </Link>
        );
      case 'no-package':
        return (
          <Link
            state="infosystem.dr"
            params={{ infosystem_uuid: infosystem.uuid, tab: 'operations' }}
          >
            {translate('Back up first')}
          </Link>
        );
      case 'no-approvers':
        return (
          <Link
            state="infosystem.manage"
            params={{ infosystem_uuid: infosystem.uuid, tab: 'team' }}
          >
            {translate('Add DR approvers to the team')}
          </Link>
        );
      default:
        return null;
    }
  };
  return (
    <div className="flex flex-col gap-2" data-testid="recovery-gaps">
      <h3 className="mb-0 text-sm font-semibold text-primary">
        {translate('Gaps')}
      </h3>
      {gaps.map((gap, index) => (
        <AlertItem
          key={`${gap.kind}-${gap.subject}-${index}`}
          variant={
            gap.kind === 'no-package' || gap.kind === 'no-target-profile'
              ? 'error'
              : 'warning'
          }
          data-testid="recovery-gap"
          data-kind={gap.kind}
          title={
            gap.subject
              ? translate('{kind}: {subject}', {
                  kind: getGapLabel(gap.kind),
                  subject: gap.subject,
                })
              : getGapLabel(gap.kind)
          }
          body={gap.detail}
          actions={fixOf(gap)}
        />
      ))}
    </div>
  );
};

/**
 * One row for all components without checks: they share the detail, and
 * a row each would bury the other gaps.
 */
export const groupGaps = (gaps: DrRecoveryGap[]): DrRecoveryGap[] => {
  const unchecked = gaps.filter(
    (gap) => gap.kind === 'component-without-checks',
  );
  if (unchecked.length < 2) return [...gaps];
  const rest = gaps.filter((gap) => gap.kind !== 'component-without-checks');
  return [
    ...rest,
    {
      ...unchecked[0],
      subject: unchecked.map((gap) => gap.subject).join(', '),
    },
  ];
};

/** Why a recovery cannot be started now, or nothing when it can. */
export const getRecoverReason = ({
  policy,
  plan,
  busy,
}: {
  policy?: DrPolicy;
  plan?: DrRecoveryPlan;
  busy: boolean;
}) => {
  if (busy) {
    return translate('An operation is still going: wait for it, or abort it.');
  }
  if (!policy?.created) {
    return translate('Save a DR policy first.');
  }
  if (policy.executor !== 'agent') {
    return translate(
      'The built-in executor cannot recover: choose the agent in the DR policy.',
    );
  }
  if (
    !policy.profiles?.length ||
    plan?.gaps.some((gap) => gap.kind === 'no-target-profile')
  ) {
    return translate('Choose a target profile in the DR policy first.');
  }
  if (plan?.gaps.some((gap) => gap.kind === 'no-package')) {
    return translate('There is no package to recover from yet: back up first.');
  }
  return undefined;
};

const RecoverButton: FC<{
  infosystem: Infosystem;
  plan: DrRecoveryPlan;
  reason?: string;
}> = ({ infosystem, plan, reason }) => {
  const recover = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemsDrOperation({
        path: { uuid: infosystem.uuid },
        body: {
          operation: 'recover',
          ...(plan.revision ? { revision: plan.revision } : {}),
        } as any,
      }),
    successMessage: translate('The recovery has been requested.'),
    errorMessage: translate('Unable to start the recovery.'),
    closeModal: false,
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
    confirmation: {
      title: translate('Recover {name}', { name: infosystem.name }),
      body: translate(
        'Recover the infosystem onto {target} from revision {revision}? The recovery stops at each of its gates until it is cleared.',
        {
          target: <b>{plan.target || translate('the target')}</b>,
          revision: <b>{plan.revision || translate('the newest package')}</b>,
        },
        formatJsxTemplate,
      ),
    },
  });
  return (
    <BaseButton
      variant="primary"
      size="lg"
      label={translate('Recover')}
      iconNode={<LifebuoyIcon weight="bold" />}
      onClick={() => recover.mutate()}
      pending={recover.isPending}
      disabled={Boolean(reason)}
      disabledReason={reason}
    />
  );
};

/** What a recovery would do now: its stages, how long, and its gaps. */
const PlanCard: FC<{
  infosystem: Infosystem;
  canManage: boolean;
  canRequest: boolean;
  approverCount?: number;
  gates: DrGate[];
}> = ({ infosystem, canManage, canRequest, approverCount, gates }) => {
  const plan = useRecoveryPlan(infosystem.uuid);
  const policy = useDrPolicy(infosystem);
  const active = useActiveOperation(infosystem.uuid);
  const data = plan.data;
  // The plan cannot see the team: a gate needing more approvers than there
  // are can never clear.
  const gaps = useMemo(() => {
    const needed = Math.max(
      0,
      ...gates
        .filter((gate) => gate.kind !== 'manual')
        .map((gate) =>
          gate.kind === 'approval'
            ? (gate.approvals_required ?? 1)
            : (gate.confirmations_required ?? 1),
        ),
    );
    const list = groupGaps(data?.gaps || []);
    if (approverCount !== undefined && needed > approverCount) {
      list.unshift({
        kind: 'no-approvers' as any,
        subject: '',
        detail: translate(
          'A gate needs {people}, and the team has {approvers}.',
          {
            people: formatPeopleCount(needed),
            approvers: formatApproverCount(approverCount),
          },
        ),
      });
    }
    return list;
  }, [data, gates, approverCount]);

  return (
    <Card className="mb-6" data-testid="recovery-plan">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle as="div" className="mb-0 flex flex-wrap items-center gap-2">
          <span>{translate('Recovery plan')}</span>
          {data && <EstimateBadge plan={data} />}
        </CardTitle>
        {canRequest && data && (
          <RecoverButton
            infosystem={infosystem}
            plan={data}
            reason={getRecoverReason({
              policy: policy.data,
              plan: data,
              busy: Boolean(active.data),
            })}
          />
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {plan.isLoading ? (
          <LoadingSpinner />
        ) : plan.error ? (
          <LoadingErred loadData={plan.refetch} />
        ) : data ? (
          <>
            <p className="mb-0 text-sm text-tertiary">
              {data.revision
                ? translate('From revision {revision} onto {target}.', {
                    revision: data.revision,
                    target: data.target || translate('the target'),
                  })
                : translate(
                    'Of the system as it is now: there is no package yet.',
                  )}
            </p>
            {data.errors.length > 0 && (
              <AlertItem
                variant="error"
                title={translate('The plan cannot be worked out:')}
                body={data.errors.join(' ')}
              />
            )}
            {data.stages.length > 0 && <PlanSteps plan={data} />}
            {gaps.length > 0 && (
              <GapList
                gaps={gaps}
                infosystem={infosystem}
                policy={policy.data}
                canManage={canManage}
              />
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
};

/** Everyone who has acted on a gate run so far. */
const actorsOf = (run: DrGateRun) =>
  Array.from(
    new Set([
      ...(run.approvers || []),
      ...(run.confirmations || []).flatMap((item) => item.confirmed_by || []),
      ...(run.completed_by ? [run.completed_by] : []),
    ]),
  );

/** How many more approvals or confirmations the run needs. */
const missingOf = (run: DrGateRun) => {
  if (run.kind === 'approval') {
    return Math.max(0, run.approvals_required - run.approvals_given);
  }
  if (run.kind === 'secret') {
    return run.confirmations.reduce(
      (sum, item) => sum + Math.max(0, item.required - item.given),
      0,
    );
  }
  return run.completed_by ? 0 : 1;
};

type Work = 'transfer' | 'restore' | 'checks' | 'handover';

const WORK_AFTER_POSITION: Record<string, Work[]> = {
  'before-transfer': ['transfer', 'restore'],
  'after-restore': [],
  'before-applications': ['checks'],
  'before-handover': ['handover'],
};

const getWorkLabel = (work: Work) =>
  ({
    transfer: translate('Transfer'),
    restore: translate('Restore'),
    checks: translate('Applications and checks'),
    handover: translate('Handover'),
  })[work];

/** Which work step the DR service reports it is in. */
const workOfStage = (stage: string): Work =>
  stage === 'restore'
    ? 'restore'
    : stage === 'verify'
      ? 'checks'
      : stage === 'cleanup'
        ? 'handover'
        : 'transfer';

interface RunStep {
  key: string;
  label: string;
  run?: DrGateRun;
  work?: Work;
}

/**
 * The steps of a recovery in order: requested, then each position's gates
 * followed by the work that comes after it, then done. A gate that has run
 * is shown as it ran; one still ahead as configured.
 */
export const buildRunSteps = (op: DrOperation, gates: DrGate[]): RunStep[] => {
  const runs = op.gates || [];
  // A finished recovery is shown as it ran: a gate added since, or one it
  // never reached, was no part of it.
  const planned = isActive(op) ? gates : [];
  const steps: RunStep[] = [
    { key: 'requested', label: translate('Requested') },
  ];
  for (const position of GATE_POSITIONS) {
    const here = [
      ...runs.filter((run) => run.position === position),
      ...planned
        .filter(
          (gate) =>
            gate.position === position &&
            !runs.some((run) => run.gate === gate.uuid),
        )
        .map((gate) => ({ gate: gate.uuid, title: gate.title })),
    ];
    for (const item of here) {
      const run = 'state' in item ? (item as DrGateRun) : undefined;
      steps.push({
        key: `gate-${item.gate}`,
        label: item.title,
        run,
      });
    }
    for (const work of WORK_AFTER_POSITION[position]) {
      steps.push({ key: work, label: getWorkLabel(work), work });
    }
  }
  steps.push({ key: 'done', label: translate('Completed') });
  return steps;
};

/** Where the recovery is now, by step index. */
export const currentStepIndex = (op: DrOperation, steps: RunStep[]) => {
  if (op.state === 'COMPLETED') return steps.length - 1;
  const stuck = steps.findIndex(
    (step) => step.run && step.run.state !== 'cleared',
  );
  if (stuck >= 0) return stuck;
  if (op.state === 'PENDING') return 0;
  const work = workOfStage(op.stage);
  const index = steps.findIndex((step) => step.work === work);
  return index >= 0 ? index : 1;
};

const RunSteps: FC<{ op: DrOperation; gates: DrGate[] }> = ({ op, gates }) => {
  const steps = buildRunSteps(op, gates);
  const current = currentStepIndex(op, steps);
  const failed =
    op.state === 'FAILED' ||
    steps[current]?.run?.state === 'timed-out' ||
    op.state === 'ABORTED';
  const waiting = Boolean(steps[current]?.run) && !failed;
  return (
    <div data-testid="recovery-run-steps" className="overflow-x-auto">
      <ProgressSteps
        className="min-w-160"
        bgClass="bg-transparent"
        activeIndex={op.state === 'COMPLETED' ? steps.length : current}
        steps={steps.map((step, index) => ({
          key: step.key,
          label: step.label,
          completed: false,
          icon: step.run ? <SignpostIcon size={14} weight="bold" /> : undefined,
          variant:
            index === current
              ? failed
                ? 'danger'
                : waiting
                  ? 'warning'
                  : undefined
              : step.run
                ? 'success'
                : undefined,
          description: step.run
            ? [
                step.run.state === 'cleared'
                  ? translate('cleared after {time}', {
                      time: formatSeconds(step.run.waited_seconds),
                    })
                  : step.run.state === 'timed-out'
                    ? translate('timed out')
                    : translate('waiting {time}', {
                        time: formatSeconds(step.run.waited_seconds),
                      }),
              ]
            : step.key === 'requested'
              ? [formatDateTime(op.created)]
              : step.key === 'done' && op.finished_at
                ? [formatDateTime(op.finished_at)]
                : undefined,
        }))}
      />
    </div>
  );
};

const RunbookSheet: FC<{ run: DrGateRun }> = ({ run }) => (
  <Sheet>
    <SheetTrigger asChild>
      <BaseButton
        variant="secondary"
        label={translate('Open runbook')}
        iconNode={<BookOpenTextIcon weight="bold" />}
      />
    </SheetTrigger>
    <SheetContent side="right" className="w-full sm:max-w-xl">
      <SheetHeader>
        <SheetTitle>{run.title}</SheetTitle>
      </SheetHeader>
      <div className="overflow-y-auto p-4">
        <SafeMarkdown text={run.instructions} />
      </div>
    </SheetContent>
  </Sheet>
);

/** The gate a recovery waits at: what it needs, who did what, and the buttons. */
export const GateCard: FC<{
  op: DrOperation;
  run: DrGateRun;
}> = ({ op, run }) => {
  const queryClient = useQueryClient();
  const refetch = () =>
    queryClient.invalidateQueries({ queryKey: [DR_QUERY_KEY] });
  const timedOut = run.state === 'timed-out';
  // What the viewer may do here, as the API decides it for this request.
  const you = run.you;
  const canAct = Boolean(you?.can_act);
  const reason =
    you?.reason ||
    (timedOut
      ? translate('The gate timed out.')
      : translate('You cannot act on this gate.'));

  const approve = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemDrOperationsGateApprove({
        path: { uuid: op.uuid },
        body: { gate: run.gate },
      }),
    successMessage: translate('Your approval has been recorded.'),
    errorMessage: translate('Unable to approve.'),
    closeModal: false,
    refetch,
    confirmation: {
      title: translate('Approve {title}', { title: run.title }),
      body: translate(
        'Approve the gate {title}, so the recovery may go on once enough people have?',
        { title: <b>{run.title}</b> },
        formatJsxTemplate,
      ),
    },
  });
  const confirm = useManagedMutation<unknown, unknown, string>({
    mutationFn: (secretName) =>
      infosystemDrOperationsGateConfirm({
        path: { uuid: op.uuid },
        body: { gate: run.gate, secret_name: secretName },
      }),
    successMessage: translate('Your confirmation has been recorded.'),
    errorMessage: translate('Unable to confirm.'),
    closeModal: false,
    refetch,
  });
  const complete = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemDrOperationsGateComplete({
        path: { uuid: op.uuid },
        body: { gate: run.gate },
      }),
    successMessage: translate('The step has been marked done.'),
    errorMessage: translate('Unable to mark the step done.'),
    closeModal: false,
    refetch,
    confirmation: {
      title: translate('Mark step done'),
      body: translate(
        'Mark {title} done? The recovery goes on at once.',
        { title: <b>{run.title}</b> },
        formatJsxTemplate,
      ),
    },
  });

  const missing = missingOf(run);
  const actors = actorsOf(run);
  const timeout = run.timeout_seconds;

  return (
    <Card
      className={timedOut ? 'border-danger' : 'border-warning'}
      data-testid="recovery-gate-card"
      data-state={run.state}
    >
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle as="div" className="mb-0 flex flex-wrap items-center gap-2">
          <SignpostIcon weight="bold" />
          <span>{run.title}</span>
          <Badge variant={timedOut ? 'danger' : 'warning'}>
            {timedOut ? translate('Timed out') : getGateKindLabel(run.kind)}
          </Badge>
        </CardTitle>
        <span className="text-sm text-tertiary">
          {describeGateRequirement(run as any)}
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {timedOut && (
          <AlertItem
            variant="error"
            title={translate('Nobody cleared the gate in time.')}
            body={translate(
              'The recovery failed with input-timeout at {time}. Start a new recovery once the gate can be cleared.',
              { time: formatDateTime(run.deadline) },
            )}
          />
        )}
        {run.instructions && (
          <div className="text-sm" data-testid="recovery-gate-instructions">
            <SafeMarkdown text={run.instructions} smallTitles />
          </div>
        )}
        {run.kind === 'secret' && (
          <ul className="mb-0 flex list-none flex-col gap-2 ps-0">
            {run.confirmations.map((item) => (
              <li
                key={item.secret_name}
                className="flex flex-wrap items-center gap-2"
                data-testid="recovery-secret"
              >
                <KeyIcon weight="bold" />
                <span className="font-medium">{item.secret_name}</span>
                <span className="text-sm text-tertiary">
                  {translate('{given} of {required} shares', {
                    given: item.given,
                    required: item.required,
                  })}
                </span>
                {item.confirmed_by.map((name) => (
                  <Tag key={name} size="sm">
                    {name}
                  </Tag>
                ))}
                {!timedOut && you?.secrets?.includes(item.secret_name) && (
                  <BaseButton
                    variant="secondary"
                    size="sm"
                    label={translate('Confirm key share')}
                    aria-label={translate('Confirm key share of {name}', {
                      name: item.secret_name,
                    })}
                    onClick={() => confirm.mutate(item.secret_name)}
                    pending={
                      confirm.isPending &&
                      confirm.variables === item.secret_name
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {run.kind === 'secret' && !timedOut && !you?.secrets?.length && (
          <p
            className="mb-0 text-sm text-tertiary"
            data-testid="recovery-gate-reason"
          >
            {reason}
          </p>
        )}
        {run.kind !== 'secret' && actors.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-tertiary">
              {run.kind === 'approval'
                ? translate('Approved by')
                : translate('Done by')}
            </span>
            {actors.map((name) => (
              <Tag key={name} size="sm">
                <CheckIcon weight="bold" /> {name}
              </Tag>
            ))}
          </div>
        )}
        {!timedOut && missing > 0 && run.kind !== 'manual' && (
          <p className="mb-0 font-medium" data-testid="recovery-gate-missing">
            {run.kind === 'approval'
              ? formatMoreApprovalsNeeded(missing)
              : formatMoreConfirmationsNeeded(missing)}
          </p>
        )}
        {timeout ? (
          <div className="flex flex-col gap-1">
            <span className="text-sm text-tertiary">
              {translate('Waiting {waited} of {timeout}', {
                waited: formatSeconds(run.waited_seconds),
                timeout: formatSeconds(timeout),
              })}
            </span>
            <Progress
              value={Math.min(run.waited_seconds, timeout)}
              max={timeout}
              variant={timedOut ? 'danger' : 'warning'}
              label={translate('Time waited at the gate')}
            />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {run.kind === 'approval' && !timedOut && (
            <BaseButton
              variant="primary"
              label={translate('Approve')}
              iconNode={<SealCheckIcon weight="bold" />}
              onClick={() => approve.mutate()}
              pending={approve.isPending}
              disabled={!canAct}
              disabledReason={reason}
            />
          )}
          {run.kind === 'manual' && !timedOut && (
            <BaseButton
              variant="primary"
              label={translate('Mark step done')}
              iconNode={<CheckIcon weight="bold" />}
              onClick={() => complete.mutate()}
              pending={complete.isPending}
              disabled={!canAct}
              disabledReason={reason}
            />
          )}
          {run.instructions && <RunbookSheet run={run} />}
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * A warning when the team has too few approvers, the requester aside, to
 * clear the gate the recovery waits at.
 */
const ApproverShortage: FC<{
  op: DrOperation;
  run: DrGateRun;
  approvers: Set<string>;
}> = ({ op, run, approvers }) => {
  if (run.state !== 'pending' || run.kind === 'manual') return null;
  const needed =
    run.kind === 'approval'
      ? run.approvals_required
      : Math.max(0, ...run.confirmations.map((item) => item.required));
  const available = [...approvers].filter(
    (uuid) => uuid !== op.requested_by_uuid,
  ).length;
  if (available >= needed) return null;
  return (
    <AlertItem
      variant="warning"
      data-testid="recovery-approver-shortage"
      title={translate(
        'The gate needs {people}, and the team has {approvers} besides the requester.',
        {
          people: formatPeopleCount(needed),
          approvers: formatApproverCount(available),
        },
      )}
    />
  );
};

/** A recovery as it goes, or as it went: its steps, cleared gates, the gate it waits at. */
export const RecoveryRun: FC<{
  op: DrOperation;
  gates: DrGate[];
  /** The team's DR approvers, when known. */
  approvers?: Set<string>;
}> = ({ op, gates, approvers }) => {
  const cleared = (op.gates || []).filter((run) => run.state === 'cleared');
  const open = (op.gates || []).find((run) => run.state !== 'cleared');
  const active = isActive(op);
  return (
    <Card className="mb-6" data-testid="recovery-run">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle as="div" className="mb-0 flex flex-wrap items-center gap-2">
          <span>
            {active ? translate('Recovery') : translate('Last recovery')}
          </span>
          <Badge variant={STATE_VARIANTS[op.state] || 'neutral'}>
            {getStateLabel(op.state)}
          </Badge>
        </CardTitle>
        <span className="text-sm text-tertiary">
          {translate('Requested by {name} at {time}', {
            name: op.requested_by_name || translate('unknown'),
            time: formatDateTime(op.created),
          })}
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <RunSteps op={op} gates={gates} />
        {cleared.map((run) => (
          <AlertItem
            key={run.uuid}
            variant="success"
            data-testid="recovery-cleared-gate"
            title={translate('{title} cleared at {time}', {
              title: run.title,
              time: run.cleared_at ? formatDateTime(run.cleared_at) : '',
            })}
            body={
              actorsOf(run).length
                ? translate('By {names}.', { names: actorsOf(run).join(', ') })
                : undefined
            }
          />
        ))}
        {/* Only a recovery still going waits at a gate. */}
        {open && active && approvers && (
          <ApproverShortage op={op} run={open} approvers={approvers} />
        )}
        {open && active && <GateCard op={op} run={open} />}
        {op.state === 'FAILED' && (
          <AlertItem
            variant="error"
            data-testid="recovery-failed"
            title={
              open?.state === 'timed-out'
                ? translate(
                    'The recovery failed: nobody cleared {title} in time.',
                    {
                      title: open.title,
                    },
                  )
                : translate('The recovery failed: {reason}', {
                    reason: op.reason_code || translate('no reason given'),
                  })
            }
          />
        )}
      </CardContent>
    </Card>
  );
};

/**
 * The Recovery tab: the recovery running now (or the last one), the plan of
 * the next, and the gates it stops at.
 */
export const RecoveryTab: FC<{
  infosystem: Infosystem;
  canManage: boolean;
  canRequest: boolean;
}> = ({ infosystem, canManage, canRequest }) => {
  const latest = useLatestRecovery(infosystem.uuid);
  const gates = useGates(infosystem.uuid);
  const policy = useDrPolicy(infosystem);
  const approvers = useApprovers(infosystem.uuid);
  const op = latest.data;
  const running = Boolean(op && isActive(op));
  return (
    <>
      {op && running && (
        <RecoveryRun
          op={op}
          gates={gates.data || []}
          approvers={approvers.data}
        />
      )}
      {!running && (
        <PlanCard
          infosystem={infosystem}
          canManage={canManage}
          canRequest={canRequest}
          approverCount={approvers.data?.size}
          gates={gates.data || []}
        />
      )}
      {op && !running && <RecoveryRun op={op} gates={gates.data || []} />}
      <GatesTable
        infosystem={infosystem}
        policy={policy.data}
        canManage={canManage}
      />
    </>
  );
};
