import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  InfosystemTemplate,
  infosystemTemplatesDestroy,
  infosystemTemplatesList,
} from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { CreateModalButton } from '@/core/buttons';
import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';

import { TemplatePreview } from '../TemplatePreview';

const TemplateFormDialog = lazyComponent(() =>
  import('./TemplateFormDialog').then((module) => ({
    default: module.TemplateFormDialog,
  })),
);

const EditAction: FC<{ row: InfosystemTemplate; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Edit')}
      iconNode={<PencilSimpleIcon weight="bold" />}
      action={() =>
        openDialog(TemplateFormDialog, {
          resolve: { template: row, refetch },
          size: 'xl',
        })
      }
    />
  );
};

const DeleteAction: FC<{ row: InfosystemTemplate; refetch(): void }> = ({
  row,
  refetch,
}) => {
  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => infosystemTemplatesDestroy({ path: { uuid: row.uuid } }),
    successMessage: translate('The template has been deleted.'),
    errorMessage: translate('Unable to delete the template.'),
    refetch,
    closeModal: false,
    confirmation: {
      title: translate('Delete template'),
      body: translate(
        'Delete the template {name}? Infosystems started from it keep their components.',
        { name: row.name },
      ),
    },
  });
  return (
    <ActionItem
      title={translate('Delete')}
      iconNode={<TrashIcon weight="bold" />}
      className="text-danger"
      action={() => mutation.mutate()}
    />
  );
};

/** Typical infosystems, curated by staff, to price and start from. */
export const TemplatesAdminList: FC = () => {
  const tableProps = useTable({
    table: 'InfosystemTemplatesAdmin',
    fetchData: createFetcher(infosystemTemplatesList),
  });
  const columns = useMemo<Column<InfosystemTemplate>[]>(
    () => [
      {
        title: translate('Name'),
        render: ({ row }) => row.name,
        export: 'name',
      },
      {
        title: translate('State'),
        render: ({ row }) => (
          <Badge variant={row.state === 'published' ? 'success' : 'neutral'}>
            {row.state === 'published'
              ? translate('Published')
              : translate('Draft')}
          </Badge>
        ),
        export: 'state',
      },
      {
        title: translate('Version'),
        render: ({ row }) => row.version,
        export: 'version',
      },
      {
        title: translate('Functions'),
        render: ({ row }) => row.components?.length || 0,
        export: (row) => row.components?.length || 0,
      },
      {
        title: translate('Without a category'),
        render: ({ row }) =>
          row.components?.filter((component) => !component.category).length ||
          0,
      },
      {
        title: translate('Modified'),
        render: ({ row }) => formatDateTime(row.modified),
        export: (row) => formatDateTime(row.modified),
      },
    ],
    [],
  );
  return (
    <Table<InfosystemTemplate>
      {...tableProps}
      columns={columns}
      title={translate('Infosystem templates')}
      verboseName={translate('templates')}
      enableExport
      expandableRow={({ row }) => <TemplatePreview template={row} />}
      tableActions={
        <CreateModalButton
          dialog={TemplateFormDialog}
          resolve={{ refetch: tableProps.fetch }}
          size="xl"
        />
      }
      rowActions={({ row }) => (
        <ActionsDropdown row={row} refetch={tableProps.fetch}>
          <EditAction row={row} refetch={tableProps.fetch} />
          <DeleteAction row={row} refetch={tableProps.fetch} />
        </ActionsDropdown>
      )}
    />
  );
};
