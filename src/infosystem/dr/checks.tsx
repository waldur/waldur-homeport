import {
  PencilSimpleIcon,
  PlusIcon,
  StethoscopeIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FORM_ERROR } from 'final-form';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  DrPolicy,
  Infosystem,
  infosystemComponentsList,
  infosystemsDrPolicyUpdate,
} from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { required } from '@/core/validators';
import {
  NumberGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

import { canWriteInfosystems } from '../permissions';

import { toPolicyRequest, useSavePolicy } from './DrPolicyDialog';
import { DR_QUERY_KEY } from './labels';

/**
 * An application check of the DR policy, as the DRIM schema's `check`
 * defines it. A validation runs them on the restored copy.
 */
export interface ApplicationCheck {
  type: string;
  target?: string;
  from?: string;
  expect?: 'reachable' | 'blocked';
  expectStatus?: number;
  condition?: string;
  script?: string;
  runOn?: string;
  timeoutSeconds?: number;
}

/** The types a person adds; the package checks run on their own. */
const CHECK_TYPES = [
  'tcp',
  'http',
  'vm-running',
  'guest-agent',
  'k8s-workload-ready',
  'script',
];

const getCheckTypeLabel = (type: string) =>
  ({
    tcp: translate('TCP connection'),
    http: translate('HTTP request'),
    'vm-running': translate('VM running'),
    'guest-agent': translate('Guest agent'),
    'k8s-workload-ready': translate('Kubernetes workload ready'),
    script: translate('Script'),
    checksum: translate('Checksum'),
    'manifest-schema': translate('Manifest schema'),
  })[type] ?? type;

/** Where a check looks: `is-app-1 → is-db-1:5432`, or where a script runs. */
const describeTarget = (check: ApplicationCheck) => {
  if (check.type === 'script') {
    return check.runOn
      ? translate('runs on {component}', { component: check.runOn })
      : null;
  }
  if (!check.target) return null;
  return check.from ? `${check.from} → ${check.target}` : check.target;
};

/** What the check expects to find. */
const describeExpectation = (check: ApplicationCheck) => {
  switch (check.type) {
    case 'tcp':
      return check.expect === 'blocked'
        ? translate('Blocked')
        : translate('Reachable');
    case 'http':
      return translate('Status {status}', {
        status: check.expectStatus ?? '?',
      });
    case 'vm-running':
      return translate('Running');
    case 'guest-agent':
      return translate('Agent answers');
    case 'k8s-workload-ready':
      return check.condition || null;
    case 'script':
      return translate('Exits successfully');
    default:
      return null;
  }
};

const checksOf = (policy?: DrPolicy): ApplicationCheck[] =>
  Array.isArray(policy?.application_checks)
    ? (policy.application_checks as unknown as ApplicationCheck[])
    : [];

/** A script check runs inside the guests: only the organization sets one. */
const isScript = (check: ApplicationCheck) =>
  check.type === 'script' || 'script' in check;

/** May the user add or change script checks? The organization, or staff. */
const useCanSetScripts = (infosystem: Infosystem) => {
  const user = useUser();
  return (
    Boolean(user?.is_staff) || canWriteInfosystems(user, infosystem.customer)
  );
};

/** The names of the infosystem's components, for the pickers. */
const useComponentNames = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['InfosystemDrCheckComponents', infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemComponentsList({
          query: {
            infosystem_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ).then((rows) => rows.map((row) => row.name)),
  });

interface CheckValues {
  type: string;
  component: string;
  port: number | string;
  from: string;
  expect: string;
  expectStatus: number | string;
  condition: string;
  script: string;
  runOn: string;
  timeoutSeconds: number | string;
}

const toValues = (check?: ApplicationCheck): CheckValues => {
  const [component, port] = (check?.target || '').split(':');
  return {
    type: check?.type || 'tcp',
    component: component || '',
    port: port || '',
    from: check?.from || '',
    expect: check?.expect || 'reachable',
    expectStatus: check?.expectStatus ?? 200,
    condition: check?.condition || '',
    script: check?.script || '',
    runOn: check?.runOn || '',
    timeoutSeconds: check?.timeoutSeconds ?? '',
  };
};

/** The check the values say, with only the keys of its type. */
export const toCheck = (values: CheckValues): ApplicationCheck => {
  const check: ApplicationCheck = { type: values.type };
  const withPort = values.type === 'tcp' || values.type === 'http';
  if (values.type !== 'script' && values.component) {
    check.target =
      withPort && values.port
        ? `${values.component}:${values.port}`
        : values.component;
  }
  if (values.type === 'tcp') {
    if (values.from) check.from = values.from;
    check.expect = values.expect as ApplicationCheck['expect'];
  }
  if (values.type === 'http') check.expectStatus = Number(values.expectStatus);
  if (values.type === 'k8s-workload-ready') check.condition = values.condition;
  if (values.type === 'script') {
    check.script = values.script;
    check.runOn = values.runOn;
  }
  if (values.timeoutSeconds !== '' && values.timeoutSeconds !== null) {
    check.timeoutSeconds = Number(values.timeoutSeconds);
  }
  return check;
};

/** The form field a key of the check is edited in. */
const FIELD_OF_KEY: Record<string, keyof CheckValues> = {
  type: 'type',
  target: 'component',
  from: 'from',
  expect: 'expect',
  expectStatus: 'expectStatus',
  condition: 'condition',
  script: 'script',
  runOn: 'runOn',
  timeoutSeconds: 'timeoutSeconds',
};

/**
 * The API's refusal of the list, on the fields of the check being edited:
 * `3/expectStatus: 99 is less than the minimum of 100` names the check by
 * its place and the key; what names no key of it goes above the fields.
 */
export const refusalToErrors = (
  error: unknown,
  index: number,
): Record<string, string> => {
  const body = getErrorBody(error) as any;
  const messages: string[] = Array.isArray(body?.application_checks)
    ? body.application_checks
    : body?.detail
      ? [body.detail]
      : [];
  const errors: Record<string, string> = {};
  const general: string[] = [];
  for (const message of messages) {
    const match = /^(\d+)(?:\/([^:]+))?: (.*)$/.exec(String(message));
    const field =
      match && Number(match[1]) === index && match[2]
        ? FIELD_OF_KEY[match[2].split('/')[0]]
        : undefined;
    if (field) {
      errors[field] = match[3];
    } else {
      general.push(match ? match[3] : String(message));
    }
  }
  if (general.length) errors[FORM_ERROR] = general.join(' ');
  return errors;
};

const CheckDialog: FC<{
  resolve: {
    infosystem: Infosystem;
    policy: DrPolicy;
    /** The place of the check edited; none for a new one. */
    index?: number;
    canSetScripts: boolean;
  };
}> = ({ resolve: { infosystem, policy, index, canSetScripts } }) => {
  const checks = checksOf(policy);
  const editing = index !== undefined ? checks[index] : undefined;
  const components = useComponentNames(infosystem.uuid);
  const componentOptions = (components.data || []).map((name) => ({
    value: name,
    label: name,
  }));
  const save = useSavePolicy(infosystem);
  const initialValues = useMemo(() => toValues(editing), [editing]);
  const place = index ?? checks.length;
  return (
    <Form<CheckValues>
      initialValues={initialValues}
      onSubmit={async (values) => {
        const list = [...checks];
        list[place] = toCheck(values);
        try {
          await save.mutateAsync({
            ...toPolicyRequest(policy),
            application_checks: list as any,
          });
        } catch (error) {
          return refusalToErrors(error, place);
        }
      }}
      render={({ handleSubmit, submitting, values, submitError }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              editing
                ? translate('Edit application check')
                : translate('Add application check')
            }
            subtitle={translate(
              'A validation runs the check on the restored copy; a recovery runs it before the handover.',
            )}
            iconNode={<StethoscopeIcon weight="bold" />}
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
            {submitError && (
              <AlertItem
                variant="error"
                className="mb-4"
                data-testid="dr-check-error"
                title={submitError}
              />
            )}
            <SelectGroup
              name="type"
              label={translate('Type')}
              options={CHECK_TYPES.map((type) => ({
                value: type,
                label: getCheckTypeLabel(type),
                isDisabled: type === 'script' && !canSetScripts,
              }))}
              simpleValue
              isClearable={false}
              description={
                canSetScripts
                  ? undefined
                  : translate(
                      'Only the organization adds or changes script checks: a script runs inside the guests.',
                    )
              }
            />
            {values.type !== 'script' && (
              <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
                <SelectGroup
                  name="component"
                  label={translate('Component')}
                  options={componentOptions}
                  simpleValue
                  isClearable={false}
                  required
                  validate={required}
                  isLoading={components.isLoading}
                />
                {(values.type === 'tcp' || values.type === 'http') && (
                  <NumberGroup
                    name="port"
                    label={translate('Port')}
                    min={1}
                    max={65535}
                    description={translate('Empty for the default.')}
                  />
                )}
              </div>
            )}
            {values.type === 'tcp' && (
              <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
                <SelectGroup
                  name="from"
                  label={translate('From')}
                  options={componentOptions}
                  simpleValue
                  isClearable
                  placeholder={translate('The DR service')}
                  description={translate(
                    'The component the connection is tried from.',
                  )}
                />
                <SelectGroup
                  name="expect"
                  label={translate('Expect')}
                  options={[
                    { value: 'reachable', label: translate('Reachable') },
                    { value: 'blocked', label: translate('Blocked') },
                  ]}
                  simpleValue
                  isClearable={false}
                  description={translate(
                    'Blocked counts only when the target is known to listen.',
                  )}
                />
              </div>
            )}
            {values.type === 'http' && (
              <NumberGroup
                name="expectStatus"
                label={translate('Expected status')}
                min={100}
                max={599}
                required
                validate={required}
              />
            )}
            {values.type === 'k8s-workload-ready' && (
              <StringGroup
                name="condition"
                label={translate('Condition')}
                required
                validate={required}
                placeholder={translate('e.g. Available')}
              />
            )}
            {values.type === 'script' && (
              <>
                <SelectGroup
                  name="runOn"
                  label={translate('Runs on')}
                  options={componentOptions}
                  simpleValue
                  isClearable={false}
                  required
                  validate={required}
                />
                <TextGroup
                  name="script"
                  label={translate('Script')}
                  required
                  validate={required}
                  description={translate(
                    'Runs in the guest; the check passes when it exits with 0.',
                  )}
                />
              </>
            )}
            <NumberGroup
              name="timeoutSeconds"
              label={translate('Timeout (seconds)')}
              min={1}
              description={translate('Empty for the default.')}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

interface CheckRow {
  index: number;
  check: ApplicationCheck;
}

const DeleteCheckAction: FC<{
  row: CheckRow;
  infosystem: Infosystem;
  policy: DrPolicy;
}> = ({ row, infosystem, policy }) => {
  const remove = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemsDrPolicyUpdate({
        path: { uuid: infosystem.uuid },
        body: {
          ...toPolicyRequest(policy),
          application_checks: checksOf(policy).filter(
            (_, index) => index !== row.index,
          ) as any,
        },
      }),
    successMessage: translate('The check has been deleted.'),
    errorMessage: translate('Unable to delete the check.'),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
    closeModal: false,
    confirmation: {
      title: translate('Delete application check'),
      body: translate(
        'Delete the check {check}? Validations no longer run it.',
        {
          check: (
            <b>
              {[getCheckTypeLabel(row.check.type), describeTarget(row.check)]
                .filter(Boolean)
                .join(' ')}
            </b>
          ),
        },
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
 * The application checks of the DR policy: what a validation, and a
 * recovery before its handover, check on the restored copy.
 */
export const ApplicationChecksTable: FC<{
  infosystem: Infosystem;
  policy: DrPolicy;
  canManage: boolean;
}> = ({ infosystem, policy, canManage }) => {
  const { openDialog } = useModal();
  const canSetScripts = useCanSetScripts(infosystem);
  const rows = useMemo<CheckRow[]>(
    () => checksOf(policy).map((check, index) => ({ check, index })),
    [policy],
  );
  const tableProps = useRowsTable(
    `InfosystemDrChecks-${infosystem.uuid}`,
    rows,
    policy,
  );
  const open = (index?: number) =>
    openDialog(CheckDialog, {
      resolve: { infosystem, policy, index, canSetScripts },
      size: 'lg',
    });
  const columns: Column<CheckRow>[] = [
    {
      title: translate('Check'),
      render: ({ row }) => <>{getCheckTypeLabel(row.check.type)}</>,
    },
    {
      title: translate('Target'),
      render: ({ row }) => renderFieldOrDash(describeTarget(row.check)),
    },
    {
      title: translate('Expectation'),
      render: ({ row }) => renderFieldOrDash(describeExpectation(row.check)),
    },
    {
      title: translate('Timeout'),
      render: ({ row }) =>
        renderFieldOrDash(
          row.check.timeoutSeconds
            ? translate('{seconds}s', { seconds: row.check.timeoutSeconds })
            : null,
        ),
    },
  ];
  return (
    <Table<CheckRow>
      {...tableProps}
      rowKey="index"
      columns={columns}
      title={translate('Application checks')}
      verboseName={translate('application checks')}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No application check: a validation proves the VMs run, not that the applications answer.',
      )}
      tableActions={
        canManage ? (
          <BaseButton
            variant="primary"
            size="lg"
            label={translate('Add check')}
            iconNode={<PlusIcon weight="bold" />}
            onClick={() => open()}
          />
        ) : undefined
      }
      rowActions={
        canManage
          ? ({ row }) => {
              const locked = isScript(row.check) && !canSetScripts;
              const reason = translate(
                'Only the organization changes script checks.',
              );
              return (
                <ActionsDropdown row={row} refetch={tableProps.fetch}>
                  <ActionItem
                    title={translate('Edit')}
                    iconNode={<PencilSimpleIcon weight="bold" />}
                    action={() => open(row.index)}
                    disabled={locked}
                    tooltip={locked ? reason : undefined}
                  />
                  <DeleteCheckAction
                    row={row}
                    infosystem={infosystem}
                    policy={policy}
                  />
                </ActionsDropdown>
              );
            }
          : undefined
      }
    />
  );
};
