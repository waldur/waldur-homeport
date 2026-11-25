import {
  ArrowDownIcon,
  ArrowUpIcon,
  PencilSimpleIcon,
  PlusIcon,
  SignpostIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useEffect, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  DrGate,
  DrGateKindEnum,
  DrGatePositionEnum,
  DrPolicy,
  Infosystem,
  infosystemDrGatesCreate,
  infosystemDrGatesDestroy,
  infosystemDrGatesList,
  infosystemDrGatesPartialUpdate,
  infosystemDrGatesReorder,
} from 'waldur-js-client';

import { Badge, BaseButton } from 'waldur-ui';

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
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { useNotify } from '@/store/notify';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { DR_QUERY_KEY } from './labels';
import { DurationField } from './protection';

/** The most people a gate may ask for, as the API allows. */
const MAX_PEOPLE = 20;

const GATES_QUERY_KEY = 'InfosystemDRGates';

/** Where a gate may stand in a recovery, in that order. */
export const GATE_POSITIONS: DrGatePositionEnum[] = [
  'before-transfer',
  'after-restore',
  'before-applications',
  'before-handover',
];

const getPositionLabel = (position: string) =>
  ({
    'before-transfer': translate('Before the transfer'),
    'after-restore': translate('After the restore'),
    'before-applications': translate('Before the applications start'),
    'before-handover': translate('Before the handover'),
  })[position] ?? position;

export const getGateKindLabel = (kind: string) =>
  ({
    approval: translate('Approval'),
    secret: translate('Secret'),
    manual: translate('Manual step'),
  })[kind] ?? kind;

const secretNamesOf = (gate: Pick<DrGate, 'secret_names'>) =>
  (Array.isArray(gate.secret_names) ? gate.secret_names : []) as string[];

/** What it takes to clear a gate, in a few words. */
export const describeGateRequirement = (gate: DrGate) => {
  if (gate.kind === 'approval') {
    return translate('{count} approvals from DR approvers', {
      count: gate.approvals_required ?? 1,
    });
  }
  if (gate.kind === 'secret') {
    return translate('{count} confirmations each of {names}', {
      count: gate.confirmations_required ?? 1,
      names: secretNamesOf(gate).join(', '),
    });
  }
  return gate.owner_role
    ? translate('Done by a holder of {role}', {
        role:
          ENV.roles.find((role) => role.name === gate.owner_role)
            ?.description || gate.owner_role,
      })
    : translate('Done by a manager of the infosystem');
};

/** The gates of the infosystem's recovery, ordered by position. */
export const useGates = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, GATES_QUERY_KEY, infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrGatesList({
          query: {
            infosystem_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ).then((data) =>
        [...data].sort(
          (a, b) =>
            GATE_POSITIONS.indexOf(a.position) -
              GATE_POSITIONS.indexOf(b.position) ||
            (a.order ?? 0) - (b.order ?? 0),
        ),
      ),
  });

interface GateValues {
  title: string;
  position: DrGatePositionEnum;
  kind: DrGateKindEnum;
  instructions: string;
  approvals_required: number | string;
  secret_names: string[];
  confirmations_required: number | string;
  owner_role: string;
  timeout: string;
}

/** Adds a gate to the recovery, or changes one; the fields follow its kind. */
export const GateDialog: FC<{
  resolve: {
    infosystem: Infosystem;
    policy?: DrPolicy;
    gate?: DrGate;
    /** The fields a new gate starts with, as a gap's fix suggests. */
    preset?: Partial<DrGate>;
  };
}> = ({ resolve: { infosystem, policy, gate, preset } }) => {
  const queryClient = useQueryClient();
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
    return {
      title: source?.title || '',
      position: source?.position || 'before-transfer',
      kind: source?.kind || 'approval',
      instructions: source?.instructions || '',
      approvals_required: source?.approvals_required ?? 2,
      secret_names: source ? secretNamesOf(source) : [],
      confirmations_required: source?.confirmations_required ?? 1,
      owner_role: source?.owner_role || '',
      timeout: source?.timeout || '1d',
    };
  }, [gate, preset]);
  const save = useManagedMutation<unknown, unknown, GateValues>({
    mutationFn: (values) => {
      const body = {
        title: values.title,
        position: values.position,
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
      return gate
        ? infosystemDrGatesPartialUpdate({ path: { uuid: gate.uuid }, body })
        : infosystemDrGatesCreate({
            body: { ...body, infosystem: infosystem.uuid },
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
          return Object.fromEntries(
            Object.keys(initialValues).map((key) => [key, first(body[key])]),
          );
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={gate ? translate('Edit gate') : translate('Add gate')}
            subtitle={translate(
              'A recovery stops at a gate until it is cleared, or fails when it waits too long.',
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
            <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
              <SelectGroup
                name="position"
                label={translate('Position')}
                options={GATE_POSITIONS.map((value) => ({
                  value,
                  label: getPositionLabel(value),
                }))}
                simpleValue
                isClearable={false}
              />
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

const DeleteGateAction: FC<{ row: DrGate; refetch(): void }> = ({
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

/**
 * The gates of the recovery, by position: a manager adds, edits, reorders
 * and deletes them; everyone else reads them.
 */
export const GatesTable: FC<{
  infosystem: Infosystem;
  policy?: DrPolicy;
  canManage: boolean;
}> = ({ infosystem, policy, canManage }) => {
  const queryClient = useQueryClient();
  const { openDialog } = useModal();
  const { showErrorResponse } = useNotify();
  const gates = useGates(infosystem.uuid);
  const rows = useMemo(() => gates.data || [], [gates.data]);
  const tableProps = useTable({
    table: `InfosystemDrGates-${infosystem.uuid}`,
    fetchData: createClientPaginatedFetcher(rows),
  });
  // The fetcher closes over the rows: fetch again when they change.
  useEffect(() => {
    tableProps.fetch();
  }, [rows]);
  const refetch = () =>
    queryClient.invalidateQueries({ queryKey: [DR_QUERY_KEY] });

  /** Moves a gate one place within its position. */
  const move = async (gate: DrGate, step: -1 | 1) => {
    const siblings = rows.filter((row) => row.position === gate.position);
    const index = siblings.findIndex((row) => row.uuid === gate.uuid);
    const swap = siblings[index + step];
    if (!swap) return;
    const order = rows.map((row) =>
      row.uuid === gate.uuid
        ? swap.uuid
        : row.uuid === swap.uuid
          ? gate.uuid
          : row.uuid,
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

  const columns = useMemo<Column<DrGate>[]>(
    () => [
      {
        title: translate('Position'),
        render: ({ row }) => <>{getPositionLabel(row.position)}</>,
      },
      {
        title: translate('Gate'),
        render: ({ row }) => (
          <span className="flex flex-col">
            <span className="font-medium text-primary">{row.title}</span>
            {row.kind === 'manual' && row.title === 'Runbook' && (
              <span className="text-xs text-tertiary">
                {translate("The DR policy's former runbook.")}
              </span>
            )}
          </span>
        ),
      },
      {
        title: translate('Kind'),
        render: ({ row }) => (
          <Badge variant="neutral">{getGateKindLabel(row.kind)}</Badge>
        ),
      },
      {
        title: translate('Clears when'),
        render: ({ row }) => (
          <span className="text-sm">{describeGateRequirement(row)}</span>
        ),
      },
      {
        title: translate('Timeout'),
        render: ({ row }) => renderFieldOrDash(row.timeout),
      },
      ...(canManage
        ? [
            {
              title: translate('Order'),
              render: ({ row }: { row: DrGate }) => {
                const siblings = rows.filter(
                  (item) => item.position === row.position,
                );
                const index = siblings.findIndex(
                  (item) => item.uuid === row.uuid,
                );
                return (
                  <span className="inline-flex gap-1">
                    <BaseButton
                      variant="tertiary"
                      size="sm"
                      iconNode={<ArrowUpIcon weight="bold" />}
                      aria-label={translate('Move {title} up', {
                        title: row.title,
                      })}
                      disabled={index <= 0}
                      disabledReason={translate('First at its position.')}
                      onClick={() => move(row, -1)}
                    />
                    <BaseButton
                      variant="tertiary"
                      size="sm"
                      iconNode={<ArrowDownIcon weight="bold" />}
                      aria-label={translate('Move {title} down', {
                        title: row.title,
                      })}
                      disabled={index >= siblings.length - 1}
                      disabledReason={translate('Last at its position.')}
                      onClick={() => move(row, 1)}
                    />
                  </span>
                );
              },
            },
          ]
        : []),
    ],
    [canManage, rows],
  );

  return (
    <Table<DrGate>
      {...tableProps}
      columns={columns}
      title={translate('Gates')}
      verboseName={translate('gates')}
      hasPagination={false}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No gate: a recovery runs to the end without waiting for anyone.',
      )}
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown row={row} refetch={refetch}>
                <ActionItem
                  title={translate('Edit')}
                  iconNode={<PencilSimpleIcon weight="bold" />}
                  action={() =>
                    openDialog(GateDialog, {
                      resolve: { infosystem, policy, gate: row },
                      size: 'lg',
                    })
                  }
                />
                <DeleteGateAction row={row} refetch={refetch} />
              </ActionsDropdown>
            )
          : undefined
      }
      tableActions={
        canManage ? (
          <BaseButton
            variant="primary"
            label={translate('Add gate')}
            iconNode={<PlusIcon weight="bold" />}
            onClick={() =>
              openDialog(GateDialog, {
                resolve: { infosystem, policy },
                size: 'lg',
              })
            }
          />
        ) : undefined
      }
    />
  );
};
