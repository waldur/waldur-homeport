import { LinkBreakIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  Binding,
  Component,
  infosystemBindingsList,
  infosystemComponentsUnbind,
} from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { formatJsxTemplate, translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { formatBoundCount } from '../utils';

import { getOriginLabel, getScopeLabel } from './bindingLabels';
import { BoundResourceField, BoundResourceName } from './boundResource';

const UnbindAction: FC<{
  row: Binding;
  refetch(): void;
  onChange?(): void;
}> = ({ row, refetch, onChange }) => {
  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemComponentsUnbind({
        path: { uuid: row.component },
        body: { binding: row.uuid },
      }),
    successMessage: translate('Binding has been ended.'),
    errorMessage: translate('Unable to unbind resource.'),
    refetch: () => {
      refetch();
      onChange?.();
    },
    confirmation: {
      title: translate('Unbind resource'),
      body: translate(
        'End the binding of {name} to this component? The resource itself is not changed.',
        { name: <strong>{row.resource_name}</strong> },
        formatJsxTemplate,
      ),
    },
  });
  const isSelector = row.origin === 'selector';
  return (
    <ActionItem
      title={translate('Unbind')}
      iconNode={<LinkBreakIcon weight="bold" />}
      action={() => mutation.mutate()}
      disabled={isSelector || mutation.isPending}
      tooltip={
        isSelector
          ? translate(
              'The selector bound this resource. Change the selector to leave it out.',
            )
          : undefined
      }
    />
  );
};

/**
 * The bindings of one component, for its expanded row: the live ones, or with
 * `showHistory` the ended ones too. Each bound resource is read on its own
 * when the row opens, for its offering, plan, state, project and limits.
 */
export const ComponentBindingsList: FC<{
  component: Component;
  canManage: boolean;
  showHistory?: boolean;
  onChange?(): void;
}> = ({ component, canManage, showHistory, onChange }) => {
  const filter = useMemo(
    () =>
      showHistory
        ? { component_uuid: component.uuid }
        : { component_uuid: component.uuid, is_live: true },
    [component.uuid, showHistory],
  );
  const tableProps = useTable({
    table: `InfosystemComponentBindings-${component.uuid}`,
    fetchData: createFetcher(infosystemBindingsList),
    filter,
  });
  const columns = useMemo<Column<Binding>[]>(
    () =>
      [
        {
          title: translate('Resource'),
          render: ({ row }) => (
            <BoundResourceName
              uuid={row.resource_uuid}
              name={row.resource_name}
            />
          ),
        },
        {
          title: translate('Object inside'),
          render: ({ row }) => getScopeLabel(row),
        },
        {
          title: translate('Offering'),
          render: ({ row }) => (
            <BoundResourceField uuid={row.resource_uuid} field="offering" />
          ),
        },
        {
          title: translate('Plan'),
          render: ({ row }) => (
            <BoundResourceField uuid={row.resource_uuid} field="plan" />
          ),
        },
        {
          title: translate('State'),
          render: ({ row }) => (
            <BoundResourceField uuid={row.resource_uuid} field="state" />
          ),
        },
        {
          title: translate('Project'),
          render: ({ row }) => (
            <BoundResourceField uuid={row.resource_uuid} field="project" />
          ),
        },
        {
          title: translate('Limits'),
          render: ({ row }) => (
            <BoundResourceField uuid={row.resource_uuid} field="limits" />
          ),
        },
        {
          title: translate('Created'),
          render: ({ row }) => (
            <BoundResourceField uuid={row.resource_uuid} field="created" />
          ),
        },
        {
          title: translate('Origin'),
          render: ({ row }) => getOriginLabel(row.origin),
        },
        {
          title: translate('Bound at'),
          render: ({ row }) => formatDateTime(row.bound_at),
        },
        showHistory && {
          title: translate('Unbound at'),
          render: ({ row }) =>
            row.unbound_at
              ? formatDateTime(row.unbound_at)
              : translate('Still bound'),
        },
        showHistory && {
          title: translate('Unbind reason'),
          render: ({ row }) => renderFieldOrDash(row.unbind_reason),
        },
      ].filter(Boolean) as Column<Binding>[],
    [showHistory],
  );
  // A project member is listed the resources of their projects only, while
  // the component counts every live binding.
  const visible = tableProps.pagination.resultCount;
  const hidden =
    !showHistory &&
    !tableProps.loading &&
    Number.isFinite(visible) &&
    visible < component.live_bindings_count;
  return (
    <>
      {hidden && (
        <p className="text-sm text-tertiary mb-2">
          {translate(
            '{bound}. The others are resources in projects you have no role in.',
            { bound: formatBoundCount(component.live_bindings_count, visible) },
          )}
        </p>
      )}
      <Table<Binding>
        {...tableProps}
        columns={columns}
        verboseName={translate('bindings')}
        hideTitle
        hasActionBar={false}
        placeholderHasRetry={false}
        rowActions={
          canManage
            ? ({ row }) =>
                row.is_live ? (
                  <ActionsDropdown
                    row={row}
                    refetch={tableProps.fetch}
                    data={{ onChange }}
                    actions={[UnbindAction]}
                  />
                ) : null
            : undefined
        }
      />
    </>
  );
};
