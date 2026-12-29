import { FC, PropsWithChildren } from 'react';

import {
  RequestFormPartsProvider,
  RequestOptionsProps,
} from 'waldur-proposals';

import { isAccountingMode } from '@/invoices/accountingMode';
import { OptionsForm } from '@/marketplace/common/OptionsForm';
import { OrderStartDateRow } from '@/marketplace/details/plan/OrderStartDateRow';

import { PortalRequestPresentation } from './PortalRequestPresentation';

const PortalOptions = (props: RequestOptionsProps) => (
  <OptionsForm {...props} orderForm referenceInputs={false} />
);

/**
 * Gives the shared resource request form what only the portal has: its
 * settings, the order's start date and the providers' option fields.
 */
export const PortalRequestForm: FC<PropsWithChildren> = ({ children }) => (
  <PortalRequestPresentation>
    <RequestFormPartsProvider
      value={{
        vatExcluded: isAccountingMode(),
        renderStartDate: (offering) => (
          <OrderStartDateRow offering={offering} />
        ),
        Options: PortalOptions,
      }}
    >
      {children}
    </RequestFormPartsProvider>
  </PortalRequestPresentation>
);
