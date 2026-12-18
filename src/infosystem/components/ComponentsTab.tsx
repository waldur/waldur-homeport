import { LinkIcon, StackPlusIcon } from '@phosphor-icons/react';
import { FC, useCallback, useMemo, useState } from 'react';
import {
  Component,
  InfosystemEnvironment,
  infosystemComponentsDestroy,
  infosystemComponentsList,
} from 'waldur-js-client';

import { ComponentBootLevel } from 'waldur-infosystem';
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

import { exportComponentRow, getComponentExportFields } from '../exports';
import { isDisasterRecoveryVisible } from '../features';
import {
  formatUsedBy,
  getBrokenReferenceDescription,
  getBrokenReferencesWarning,
  SharedFrom,
} from '../references';
import { formatExpectedRange, getKindLabel, getRoleLabel } from '../utils';

import { ComponentBindingsList } from './ComponentBindingsList';
import { SelectorSummary } from './SelectorSummary';

const ComponentEditDialog = lazyComponent(() =>
  import('./ComponentEditDialog').then((module) => ({
    default: module.ComponentEditDialog,
  })),
);

const InfosystemDiscoverDialog = lazyComponent(() =>
  import('../create/InfosystemDiscoverDialog').then((module) => ({
    default: module.InfosystemDiscoverDialog,
  })),
);

const AddFromTemplateDialog = lazyComponent(() =>
  import('./AddFromTemplateDialog').then((module) => ({
    default: module.AddFromTemplateDialog,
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
  infosystem: InfosystemEnvironment;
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
        openDialog(ComponentEditDialog, {
          resolve: { infosystem, component: row, refetch },
          size: 'xl',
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
  const warning = getBrokenReferencesWarning(
    row.referenced_by,
    row.referenced_by_hidden_count,
  );
  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => infosystemComponentsDestroy({ path: { uuid: row.uuid } }),
    successMessage: translate('Component has been deleted.'),
    errorMessage: translate('Unable to delete component.'),
    refetch,
    confirmation: {
      title: translate('Confirmation'),
      body: (
        <>
          {translate(
            'Are you sure you want to delete the component {name}? Its bindings are deleted with it.',
            { name: <strong>{row.name}</strong> },
            formatJsxTemplate,
          )}
          {warning && (
            <p
              className="mt-3 mb-0 text-danger"
              data-testid="broken-references-warning"
            >
              {warning}
            </p>
          )}
        </>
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
  infosystem: InfosystemEnvironment;
  canManage: boolean;
  onChange?(): void;
}> = ({ infosystem, canManage, onChange }) => {
  const filter = useMemo(
    () => ({ environment_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemComponents-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemComponentsList),
    filter,
    exportFields: getComponentExportFields,
    exportRow: exportComponentRow,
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
      {
        title: translate('Name'),
        render: ({ row }) => {
          // Other infosystems with a reference to it.
          const usedBy = formatUsedBy(
            row.referenced_by,
            row.referenced_by_hidden_count,
          );
          return (
            <div>
              <div>{row.name}</div>
              {usedBy && (
                <div
                  className="text-sm text-tertiary"
                  data-testid="component-used-by"
                >
                  {usedBy}
                </div>
              )}
            </div>
          );
        },
      },
      {
        title: translate('Role'),
        render: ({ row }) => getRoleLabel(row.role),
      },
      {
        title: translate('Kind'),
        render: ({ row }) => (
          <Badge
            variant={
              row.kind === 'bound'
                ? 'primary'
                : row.kind === 'reference'
                  ? 'info'
                  : 'neutral'
            }
          >
            {getKindLabel(row.kind)}
          </Badge>
        ),
      },
      {
        title: translate('Resources from'),
        render: ({ row }) =>
          row.kind === 'reference' ? (
            <SharedFrom
              infosystemUuid={row.referenced_environment_uuid}
              infosystemName={row.referenced_environment_name}
              componentName={row.referenced_component_name}
              broken={row.broken}
              showComponent
            />
          ) : (
            <SelectorSummary component={row} />
          ),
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
        // Null when the component reaches outside the user's projects. A
        // reference binds nothing itself: its row lists its owner's.
        render: ({ row }) =>
          renderFieldOrDash(
            row.kind === 'reference' ? null : row.live_bindings_count,
          ),
      },
    ],
    [],
  );

  return (
    <Table<Component>
      {...tableProps}
      columns={columns}
      enableExport
      title={translate('Components')}
      verboseName={translate('components')}
      expandableRow={({ row }) =>
        row.kind === 'reference' ? (
          // A reference binds nothing: its resources are those its
          // component holds, shown but managed in the owner infosystem.
          row.referenced && !row.broken ? (
            <ComponentBindingsList
              component={{ ...row, uuid: row.referenced }}
              canManage={false}
              showHistory={showHistory}
            />
          ) : (
            <p className="mb-0 text-sm text-tertiary">
              {row.broken
                ? getBrokenReferenceDescription()
                : translate('The infosystem that owns it is not shown to you.')}
            </p>
          )
        ) : (
          <>
            {isDisasterRecoveryVisible() && (
              <ComponentBootLevel
                infosystemUuid={infosystem.uuid}
                component={row.name}
              />
            )}
            <ComponentBindingsList
              component={row}
              canManage={canManage}
              showHistory={showHistory}
              onChange={refetch}
            />
          </>
        )
      }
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
              dialog={AddFromTemplateDialog}
              resolve={{ infosystem, refetch }}
              size="lg"
              title={translate('Add from template')}
              iconNode={<StackPlusIcon weight="bold" />}
              variant="secondary"
            />
          )}
          {canManage && (
            <CreateModalButton
              dialog={InfosystemDiscoverDialog}
              resolve={{ infosystem, refetch }}
              size="xl"
            />
          )}
        </div>
      }
    />
  );
};
