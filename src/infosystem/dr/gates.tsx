import { SignpostIcon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  DrGate,
  DrGateKindEnum,
  DrPolicy,
  InfosystemEnvironment,
  infosystemDrGatesCreate,
  infosystemDrGatesDestroy,
  infosystemDrGatesList,
  infosystemDrGatesPartialUpdate,
} from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { ENV } from '@/core/config';
import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { required } from '@/core/validators';
import {
  MarkdownGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { formatJsxTemplate, translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';

import {
  formatApprovalsFromApprovers,
  formatConfirmationsEachOf,
} from '../plural';

import { DR_QUERY_KEY } from './labels';
import { DurationField } from './protection';
import { DrPlanOperation, PlanGate, useDrPlan } from './queries';

/** The most people a gate may ask for, as the API allows. */
const MAX_PEOPLE = 20;

const GATES_QUERY_KEY = 'InfosystemDRGates';

/** Where a gate may stand in each operation, in run order (DRIM §9.6). */
const OPERATION_POSITIONS: Record<DrPlanOperation, string[]> = {
  recover: [
    'before-transfer',
    'after-restore',
    'before-level',
    'before-applications',
    'before-checks',
    'before-handover',
  ],
  validate: [
    'before-transfer',
    'after-restore',
    'before-level',
    'before-applications',
    'before-checks',
    'before-teardown',
  ],
  failback: [
    'before-freeze',
    'before-transfer',
    'after-restore',
    'before-level',
    'before-applications',
    'before-checks',
    'before-switchover',
    'before-handover',
    'before-decommission',
  ],
};

/** Where a gate may stand in a recovery, in that order. */
export const GATE_POSITIONS = OPERATION_POSITIONS.recover;

const getPositionLabel = (position: string) =>
  ({
    'before-freeze': translate('Before the freeze'),
    'before-transfer': translate('Before the transfer'),
    'after-restore': translate('After the restore'),
    'before-level': translate('Before a boot level'),
    'before-applications': translate('Before the applications start'),
    'before-checks': translate('Before the checks'),
    'before-switchover': translate('Before the switchover'),
    'before-handover': translate('Before the handover'),
    'before-teardown': translate('Before the teardown'),
    'before-decommission': translate('Before the decommission'),
  })[position] ?? position;

export const getGateKindLabel = (kind: string) =>
  ({
    approval: translate('Approval'),
    secret: translate('Secret'),
    manual: translate('Manual step'),
  })[kind] ?? kind;

export const secretNamesOf = (gate: Pick<DrGate, 'secret_names'>) =>
  (Array.isArray(gate.secret_names) ? gate.secret_names : []) as string[];

type GateRequirement = Pick<
  DrGate,
  | 'kind'
  | 'approvals_required'
  | 'confirmations_required'
  | 'secret_names'
  | 'owner_role'
>;

/** The description of a role, or its name when there is none. */
export const getRoleLabel = (name: string) =>
  ENV.roles.find((role) => role.name === name)?.description || name;

/** What it takes to clear a gate, in a few words. */
export const describeGateRequirement = (gate: GateRequirement) => {
  if (gate.kind === 'approval') {
    return formatApprovalsFromApprovers(gate.approvals_required ?? 1);
  }
  if (gate.kind === 'secret') {
    return formatConfirmationsEachOf(
      gate.confirmations_required ?? 1,
      secretNamesOf(gate).join(', '),
    );
  }
  return gate.owner_role
    ? translate('Done by a holder of {role}', {
        role: getRoleLabel(gate.owner_role),
      })
    : translate('Done by a manager of the infosystem');
};

/** Where a gate runs: its operation, position and boot level, in run order. */
const runOrderOf = (gate: PlanGate) => {
  const operation = gate.operation ?? 'recover';
  return [
    Object.keys(OPERATION_POSITIONS).indexOf(operation),
    OPERATION_POSITIONS[operation].indexOf(gate.position ?? ''),
    gate.level ?? 0,
    gate.order ?? 0,
  ];
};

const compareRunOrder = (a: PlanGate, b: PlanGate) => {
  const left = runOrderOf(a);
  const right = runOrderOf(b);
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
};

/**
 * Every gate of the infosystem, of every operation, in run order: the
 * reorder endpoint takes them all at once.
 */
export const useGates = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, GATES_QUERY_KEY, infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrGatesList({
          query: {
            environment_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ).then((data) => [...(data as PlanGate[])].sort(compareRunOrder)),
  });

/** The value of an insert point in the Add gate dialog. */
const slotValue = (position: string, level?: number | null) =>
  `${position}:${level ?? ''}`;

interface GateValues {
  title: string;
  /** Where a new gate goes: one of the plan's insert points. */
  slot: string;
  position: string;
  level: number | string;
  kind: DrGateKindEnum;
  instructions: string;
  approvals_required: number | string;
  secret_names: string[];
  confirmations_required: number | string;
  owner_role: string;
  timeout: string;
}

/**
 * Adds a gate to an operation, at one of its insert points, or changes one;
 * the fields follow its kind.
 */
export const GateDialog: FC<{
  resolve: {
    infosystem: InfosystemEnvironment;
    policy?: DrPolicy;
    gate?: PlanGate;
    /** The operation a new gate belongs to; a recovery by default. */
    operation?: DrPlanOperation;
    /** The fields a new gate starts with, as a gap's fix suggests. */
    preset?: Partial<PlanGate>;
  };
}> = ({ resolve: { infosystem, policy, gate, operation, preset } }) => {
  const queryClient = useQueryClient();
  const gateOperation: DrPlanOperation =
    gate?.operation ?? operation ?? 'recover';
  // A new gate goes where the plan says one may: the plan is already loaded
  // by the table the dialog was opened from.
  const plan = useDrPlan(infosystem.uuid, gateOperation);
  const slots = useMemo(() => plan.data?.slots ?? [], [plan.data]);
  const secrets = ((policy?.secrets_required || []) as any[])
    .map((secret) => secret?.name)
    .filter(Boolean) as string[];
  const roles = useMemo(
    () =>
      (ENV.roles || [])
        .filter((role) => role.is_active !== false)
        .map((role) => ({
          value: role.name,
          label: role.description || role.name,
        })),
    [],
  );
  const initialValues = useMemo<GateValues>(() => {
    const source = gate || preset;
    const presetSlot =
      !gate && preset?.position
        ? slots.find(
            (slot) =>
              slot.position === preset.position &&
              (slot.level ?? null) === (preset.level ?? null),
          )
        : undefined;
    return {
      title: source?.title || '',
      slot: presetSlot ? slotValue(presetSlot.position, presetSlot.level) : '',
      position: gate?.position || 'before-transfer',
      level: gate?.level ?? '',
      kind: source?.kind || 'approval',
      instructions: source?.instructions || '',
      approvals_required: source?.approvals_required ?? 2,
      secret_names: source ? secretNamesOf(source) : [],
      confirmations_required: source?.confirmations_required ?? 1,
      owner_role: source?.owner_role || '',
      timeout: source?.timeout || '1d',
    };
  }, [gate, preset, slots]);
  const save = useManagedMutation<unknown, unknown, GateValues>({
    mutationFn: (values) => {
      const body = {
        title: values.title,
        kind: values.kind,
        instructions: values.instructions || '',
        timeout: values.timeout || null,
        ...(values.kind === 'approval'
          ? { approvals_required: Number(values.approvals_required) }
          : {}),
        ...(values.kind === 'secret'
          ? {
              secret_names: values.secret_names as any,
              confirmations_required: Number(values.confirmations_required),
            }
          : {}),
        ...(values.kind === 'manual'
          ? { owner_role: values.owner_role || '' }
          : {}),
      };
      if (gate) {
        const position = values.position;
        return infosystemDrGatesPartialUpdate({
          path: { uuid: gate.uuid },
          body: {
            ...body,
            position,
            level: position === 'before-level' ? Number(values.level) : null,
          } as any,
        });
      }
      const slot = slots.find(
        (item) => slotValue(item.position, item.level) === values.slot,
      );
      return infosystemDrGatesCreate({
        body: {
          ...body,
          environment: infosystem.uuid,
          operation: gateOperation,
          position: slot?.position,
          level: slot?.position === 'before-level' ? slot.level : null,
        } as any,
      });
    },
    successMessage: gate
      ? translate('The gate has been updated.')
      : translate('The gate has been added.'),
    errorMessage: translate('Unable to save the gate.'),
    refetch: () => queryClient.invalidateQueries({ queryKey: [DR_QUERY_KEY] }),
  });
  return (
    <Form<GateValues>
      onSubmit={async (values) => {
        try {
          await save.mutateAsync(values);
        } catch (error) {
          // Reported by useManagedMutation; field refusals go on the fields.
          const body = (getErrorBody(error) || {}) as Record<string, unknown>;
          const first = (value) => (Array.isArray(value) ? value[0] : value);
          const errors = Object.fromEntries(
            Object.keys(initialValues).map((key) => [key, first(body[key])]),
          );
          // A new gate's position and level are chosen as its insert point.
          if (!gate) {
            errors.slot =
              errors.slot || first(body.position) || first(body.level);
          }
          return errors;
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={gate ? translate('Edit gate') : translate('Add gate')}
            subtitle={translate(
              'An operation stops at a gate until it is cleared, or fails when it waits too long.',
            )}
            iconNode={<SignpostIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            <StringGroup
              name="title"
              label={translate('Title')}
              required
              validate={required}
              placeholder={translate('e.g. Cross-border release')}
            />
            {gate ? (
              <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
                <SelectGroup
                  name="position"
                  label={translate('Position')}
                  options={OPERATION_POSITIONS[gateOperation].map((value) => ({
                    value,
                    label: getPositionLabel(value),
                  }))}
                  simpleValue
                  isClearable={false}
                />
                {values.position === 'before-level' && (
                  <NumberGroup
                    name="level"
                    label={translate('Boot level')}
                    min={2}
                    required
                    validate={required}
                    description={translate(
                      'The gate stops the operation before this boot level starts.',
                    )}
                  />
                )}
              </div>
            ) : (
              <SelectGroup
                name="slot"
                label={translate('Insert point')}
                options={slots.map((slot) => ({
                  value: slotValue(slot.position, slot.level),
                  label: slot.label,
                }))}
                simpleValue
                isClearable={false}
                required
                validate={required}
                isLoading={plan.isLoading}
                description={translate(
                  'Where in the run the operation stops at the gate.',
                )}
                noOptionsMessage={() =>
                  translate('The plan has no place for a gate yet.')
                }
              />
            )}
            <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
              <SelectGroup
                name="kind"
                label={translate('Kind')}
                options={(['approval', 'secret', 'manual'] as const).map(
                  (value) => ({ value, label: getGateKindLabel(value) }),
                )}
                simpleValue
                isClearable={false}
                description={
                  values.kind === 'approval'
                    ? translate(
                        'DR approvers of the infosystem approve it; the one who asked for the recovery never can.',
                      )
                    : values.kind === 'secret'
                      ? translate(
                          'Custodians confirm they supplied a secret: its value never passes through the portal.',
                        )
                      : translate(
                          'Someone does a step by hand and marks it done.',
                        )
                }
              />
            </div>
            {values.kind === 'approval' && (
              <NumberGroup
                name="approvals_required"
                label={translate('Approvals required')}
                min={1}
                max={MAX_PEOPLE}
                description={translate('Each from a different person.')}
              />
            )}
            {values.kind === 'secret' && (
              <>
                <SelectGroup
                  name="secret_names"
                  label={translate('Secrets')}
                  options={secrets.map((name) => ({
                    value: name,
                    label: name,
                  }))}
                  simpleValue
                  isMulti
                  required
                  noOptionsMessage={() =>
                    translate('The DR policy requires no secret.')
                  }
                />
                <NumberGroup
                  name="confirmations_required"
                  label={translate('Confirmations required for each')}
                  min={1}
                  max={MAX_PEOPLE}
                  description={translate(
                    'Key shares, say: three of five custodians.',
                  )}
                />
              </>
            )}
            {values.kind === 'manual' && (
              <SelectGroup
                name="owner_role"
                label={translate('Owner role')}
                options={roles}
                simpleValue
                isClearable
                placeholder={translate('Managers of the infosystem')}
                description={translate(
                  'Who may mark the step done. Without one, the infosystem managers.',
                )}
              />
            )}
            <MarkdownGroup
              name="instructions"
              label={translate('Instructions')}
              description={translate(
                'Shown at the gate while the recovery waits: what to do, and how. Markdown.',
              )}
            />
            <DurationField
              name="timeout"
              label={translate('Timeout')}
              description={translate(
                'The recovery fails if it waits longer at the gate.',
              )}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

export const DeleteGateAction: FC<{ row: PlanGate; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const remove = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => infosystemDrGatesDestroy({ path: { uuid: row.uuid } }),
    successMessage: translate('The gate has been deleted.'),
    errorMessage: translate('Unable to delete the gate.'),
    refetch,
    closeModal: false,
    confirmation: {
      title: translate('Delete gate'),
      body: translate(
        'Delete the gate {title}? Recoveries no longer stop there.',
        { title: <b>{row.title}</b> },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={() => remove.mutate()}
      disabled={remove.isPending}
    />
  );
};
