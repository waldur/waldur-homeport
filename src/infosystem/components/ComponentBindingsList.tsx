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

import { getOriginLabel, getScopeLabel } from '../bindings/labels';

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

/** The live bindings of one component, for its expanded row. */
export const ComponentBindingsList: FC<{
  component: Component;
  canManage: boolean;
  onChange?(): void;
}> = ({ component, canManage, onChange }) => {
  const filter = useMemo(
    () => ({ component_uuid: component.uuid, is_live: true }),
    [component.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemComponentBindings-${component.uuid}`,
    fetchData: createFetcher(infosystemBindingsList),
    filter,
  });
  const columns = useMemo<Column<Binding>[]>(
    () => [
      { title: translate('Resource'), render: ({ row }) => row.resource_name },
      {
        title: translate('Object inside'),
        render: ({ row }) => getScopeLabel(row),
      },
      {
        title: translate('Origin'),
        render: ({ row }) => getOriginLabel(row.origin),
      },
      {
        title: translate('Bound at'),
        render: ({ row }) => formatDateTime(row.bound_at),
      },
    ],
    [],
  );
  return (
    <Table<Binding>
      {...tableProps}
      columns={columns}
      verboseName={translate('bindings')}
      hideTitle
      hasActionBar={false}
      placeholderHasRetry={false}
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown
                row={row}
                refetch={tableProps.fetch}
                data={{ onChange }}
                actions={[UnbindAction]}
              />
            )
          : undefined
      }
    />
  );
};
