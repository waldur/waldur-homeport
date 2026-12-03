import { FunctionComponent, useMemo } from 'react';
import { Invoice, invoicesList } from 'waldur-js-client';

import { defaultCurrency } from '@/core/formatCurrency';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { isAccountingMode } from '@/invoices/accountingMode';
import {
  getInvoiceStateLabel,
  getInvoiceStatusOptions,
} from '@/invoices/list/InvoicesFilterUtils';
import { MarkAsPaidButton } from '@/invoices/list/MarkAsPaidButton';
import { SendNotificationButton } from '@/invoices/list/SendNotificationButton';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import {
  SupportInvoicesFilter,
  SupportInvoicesFilterFormId,
  selectSupportInvoicesFilter,
} from '@/table/generated/SupportInvoicesFilter';
import Table from '@/table/Table';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

import { getSupportInvoicesTabs } from './tabs';

const TABLE_ID = 'supportInvoices';

const getUuidFromUrl = (url: string) => url?.split('/').filter(Boolean).pop();

const formatPeriod = (row: Invoice) =>
  row.year && row.month
    ? `${row.year}/${String(row.month).padStart(2, '0')}`
    : '';

const RowActions = ({ row, fetch }) => (
  <ActionsDropdown
    row={row}
    refetch={fetch}
    actions={[SendNotificationButton, MarkAsPaidButton]}
  />
);

export const SupportInvoicesList: FunctionComponent = () => {
  const user = useUser();
  const values = useFilterValues(TABLE_ID);
  const filter = useMemo(
    () => ({
      ...selectSupportInvoicesFilter(values),
      // One comma-joined value: the API reads only the last of repeated `o`s.
      o: '-year,-month',
      field: [
        'uuid',
        'customer',
        'customer_details',
        'state',
        'year',
        'month',
        'invoice_date',
        'due_date',
        'number',
        'price',
        'tax',
        'total',
      ],
    }),
    [values],
  );

  const tableProps = useTable({
    table: TABLE_ID,
    syncFiltersToURL: true,
    fetchData: createFetcher(invoicesList),
    filter,
  });

  return (
    <Table<Invoice>
      {...tableProps}
      formId={SupportInvoicesFilterFormId}
      filters={<SupportInvoicesFilter />}
      tabs={getSupportInvoicesTabs()}
      columns={[
        {
          title: isAccountingMode()
            ? translate('Record number')
            : translate('Invoice number'),
          render: ({ row }) => (
            <Link
              state="billingDetails"
              params={{
                uuid: getUuidFromUrl(row.customer),
                invoice_uuid: row.uuid,
              }}
            >
              {row.number}
            </Link>
          ),
          export: 'number',
        },
        {
          title: translate('Organization'),
          render: ({ row }) =>
            row.customer_details?.name ? (
              <Link
                state="organization-billing.billing"
                params={{ uuid: getUuidFromUrl(row.customer) }}
              >
                {row.customer_details.name}
              </Link>
            ) : (
              renderFieldOrDash(null)
            ),
          export: (row) => row.customer_details?.name ?? '',
          exportKeys: ['customer_details'],
          filter: 'customer_uuid',
        },
        {
          title: translate('Period'),
          render: ({ row }) => renderFieldOrDash(formatPeriod(row)),
          export: formatPeriod,
          exportKeys: ['year', 'month'],
        },
        {
          title: translate('State'),
          render: ({ row }) => getInvoiceStateLabel(row.state),
          filter: 'state',
          inlineFilter: (row) => [
            getInvoiceStatusOptions().find((s) => s.value === row.state),
          ],
          export: (row) => getInvoiceStateLabel(row.state),
          exportKeys: ['state'],
        },
        {
          title: translate('Invoice date'),
          render: ({ row }) => renderFieldOrDash(row.invoice_date),
          export: 'invoice_date',
        },
        {
          title: translate('Due date'),
          render: ({ row }) => renderFieldOrDash(row.due_date),
          export: 'due_date',
        },
        {
          title: translate('Price'),
          render: ({ row }) => defaultCurrency(row.price),
          export: (row) => defaultCurrency(row.price),
          exportKeys: ['price'],
        },
        {
          title: translate('Tax'),
          render: ({ row }) => defaultCurrency(row.tax),
          export: (row) => defaultCurrency(row.tax),
          exportKeys: ['tax'],
        },
        {
          title: translate('Total'),
          render: ({ row }) => defaultCurrency(row.total),
          export: (row) => defaultCurrency(row.total),
          exportKeys: ['total'],
        },
      ]}
      verboseName={
        isAccountingMode()
          ? translate('Accounting records')
          : translate('Invoices')
      }
      showPageSizeSelector
      enableExport
      // Both actions are staff-only; support alone would get an empty menu.
      rowActions={user?.is_staff ? RowActions : undefined}
    />
  );
};
