import { translate } from '@/i18n';
import { isAccountingMode } from '@/invoices/accountingMode';
import { TableTab } from '@/table/types';

const SUPPORT_INVOICES_TAB = 'invoices';
export const SUPPORT_INVOICE_ITEMS_TAB = 'items';

export const getSupportInvoicesTabs = (): TableTab[] => [
  {
    key: SUPPORT_INVOICES_TAB,
    title: isAccountingMode()
      ? translate('Accounting records')
      : translate('Invoices'),
    params: { tab: SUPPORT_INVOICES_TAB },
    default: true,
  },
  {
    key: SUPPORT_INVOICE_ITEMS_TAB,
    title: translate('Invoice items'),
    params: { tab: SUPPORT_INVOICE_ITEMS_TAB },
  },
];
