import { LinkIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { FC, useCallback, useMemo, useState } from 'react';
import {
  Component,
  Infosystem,
  infosystemComponentsDestroy,
  infosystemComponentsList,
} from 'waldur-js-client';

import { Badge, Switch } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { EditAction } from '@/form/EditAction';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { formatExpectedRange, getKindLabel, getRoleLabel } from '../utils';

import { ComponentBindingsList } from './ComponentBindingsList';
import { SelectorSummary } from './SelectorSummary';

const ComponentFormDialog = lazyComponent(() =>
  import('./ComponentFormDialog').then((module) => ({
    default: module.ComponentFormDialog,
  })),
);

const DiscoverComponentsDialog = lazyComponent(() =>
  import('../discover/DiscoverComponentsDialog').then((module) => ({
    default: module.DiscoverComponentsDialog,
  })),
);

const BindResourceDialog = lazyComponent(() =>
  import('./BindResourceDialog').then((module) => ({
    default: module.BindResourceDialog,
  })),
);

interface RowActionProps {
  row: Component;
  refetch(): void;
  infosystem: Infosystem;
}

const EditComponentAction: FC<RowActionProps> = ({
  row,
  refetch,
  infosystem,
}) => {
  const { openDialog } = useModal();
  return (
    <EditAction
      action={() =>
        openDialog(ComponentFormDialog, {
          resolve: { infosystem, component: row, refetch },
          size: 'lg',
        })
      }
    />
  );
};

const BindAction: FC<RowActionProps> = ({ row, refetch, infosystem }) => {
  const { openDialog } = useModal();
  if (row.kind !== 'bound') return null;
  return (
    <ActionItem
      title={translate('Bind resource')}
      iconNode={<LinkIcon weight="bold" />}
      action={() =>
        openDialog(BindResourceDialog, {
          resolve: { infosystem, component: row, refetch },
        })
      }
    />
  );
};

const DeleteComponentAction: FC<RowActionProps> = ({ row, refetch }) => {
  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => infosystemComponentsDestroy({ path: { uuid: row.uuid } }),
    successMessage: translate('Component has been deleted.'),
    errorMessage: translate('Unable to delete component.'),
    refetch,
    confirmation: {
      title: translate('Confirmation'),
      body: translate(
        'Are you sure you want to delete the component {name}? Its bindings are deleted with it.',
        { name: <strong>{row.name}</strong> },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={() => mutation.mutate()}
      disabled={mutation.isPending}
    />
  );
};

export const ComponentsTab: FC<{
  infosystem: Infosystem;
  canManage: boolean;
  onChange?(): void;
}> = ({ infosystem, canManage, onChange }) => {
  const filter = useMemo(
    () => ({ infosystem_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemComponents-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemComponentsList),
    filter,
  });
  const { fetch } = tableProps;
  const [showHistory, setShowHistory] = useState(false);
  // Adding or removing a component changes the infosystem's count too.
  const refetch = useCallback(() => {
    fetch();
    onChange?.();
  }, [fetch, onChange]);

  const columns = useMemo<Column<Component>[]>(
    () => [
      { title: translate('Name'), render: ({ row }) => row.name },
      {
        title: translate('Role'),
        render: ({ row }) => getRoleLabel(row.role),
      },
      {
        title: translate('Kind'),
        render: ({ row }) => (
          <Badge variant={row.kind === 'bound' ? 'primary' : 'neutral'}>
            {getKindLabel(row.kind)}
          </Badge>
        ),
      },
      {
        title: translate('Resources from'),
        render: ({ row }) => <SelectorSummary component={row} />,
      },
      {
        title: translate('Expected'),
        render: ({ row }) =>
          renderFieldOrDash(
            formatExpectedRange(row.expected_min, row.expected_max),
          ),
      },
      {
        title: translate('Live bindings'),
        // Null when the component reaches outside the user's projects.
        render: ({ row }) => renderFieldOrDash(row.live_bindings_count),
      },
    ],
    [],
  );

  return (
    <Table<Component>
      {...tableProps}
      columns={columns}
      title={translate('Components')}
      verboseName={translate('components')}
      expandableRow={({ row }) => (
        <ComponentBindingsList
          component={row}
          canManage={canManage}
          showHistory={showHistory}
          onChange={refetch}
        />
      )}
      rowActions={
        canManage
          ? ({ row }) => (
              <ActionsDropdown
                row={row}
                refetch={refetch}
                data={{ infosystem }}
                actions={[
                  EditComponentAction,
                  BindAction,
                  DeleteComponentAction,
                ]}
              />
            )
          : undefined
      }
      tableActions={
        <div className="flex items-center gap-4">
          <Switch
            label={translate('Show ended bindings')}
            checked={showHistory}
            onCheckedChange={setShowHistory}
          />
          {canManage && (
            <CreateModalButton
              dialog={DiscoverComponentsDialog}
              resolve={{ infosystem, refetch }}
              size="xl"
              title={translate('Discover components')}
              iconNode={<MagnifyingGlassIcon weight="bold" />}
              variant="secondary"
            />
          )}
          {canManage && (
            <CreateModalButton
              dialog={ComponentFormDialog}
              resolve={{ infosystem, refetch }}
              title={translate('Add component')}
            />
          )}
        </div>
      }
    />
  );
};
