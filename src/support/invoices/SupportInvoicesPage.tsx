import { useCurrentStateAndParams } from '@uirouter/react';
import { FunctionComponent } from 'react';

import { SupportInvoiceItemsContainer } from './SupportInvoiceItemsContainer';
import { SupportInvoicesList } from './SupportInvoicesList';
import { SUPPORT_INVOICE_ITEMS_TAB } from './tabs';

export const SupportInvoicesPage: FunctionComponent = () => {
  const { params } = useCurrentStateAndParams();
  return params.tab === SUPPORT_INVOICE_ITEMS_TAB ? (
    <SupportInvoiceItemsContainer />
  ) : (
    <SupportInvoicesList />
  );
};
