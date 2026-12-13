import { FC, useMemo } from 'react';
import { Checklist, checklistsAdminList } from 'waldur-js-client';

import { CHECKLIST_TABLE_ID } from 'waldur-projects';

import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { TableWithPortal } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { ChecklistsTableActions } from '../ChecklistsTableActions';
import { CHECKLIST_ADMIN_TYPES, getChecklistTypeLabel } from '../utils';

import { ChecklistExpandableRow } from './ChecklistExpandableRow';
import { ChecklistRowActions } from './ChecklistRowActions';
import { ChecklistsBulkRemoveButton } from './ChecklistsBulkRemoveButton';

export const ChecklistsTable: FC<TableWithPortal> = ({ portal }) => {
  const filter = useMemo(
    () => ({ checklist_type__in: CHECKLIST_ADMIN_TYPES }),
    [],
  );
  const tableProps = useTable({
    table: CHECKLIST_TABLE_ID,
    fetchData: createFetcher(checklistsAdminList),
    queryField: 'name',
    filter,
  });

  return (
    <Table<Checklist>
      {...tableProps}
      columns={[
        {
          title: translate('Name'),
          render: ({ row }) => row.name,
        },
        {
          title: translate('Checklist type'),
          render: ({ row }) =>
            renderFieldOrDash(getChecklistTypeLabel(row.checklist_type)),
        },
        {
          title: translate('Organization'),
          render: ({ row }) =>
            row.customer ? row.customer_name : translate('Shared'),
        },
        {
          title: translate('Questions'),
          render: ({ row }) => row.questions_count ?? '0',
        },
      ]}
      showPageSizeSelector
      verboseName={translate('Checklists')}
      portal={portal}
      hasActionBar={false}
      cardBordered={false}
      fullWidth
      hasQuery
      tableActions={<ChecklistsTableActions refetch={tableProps.fetch} />}
      rowActions={ChecklistRowActions}
      expandableRow={ChecklistExpandableRow}
      enableMultiSelect
      multiSelectActions={ChecklistsBulkRemoveButton}
    />
  );
};
