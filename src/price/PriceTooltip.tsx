import { FC } from 'react';

import {
  PriceTooltip as SharedPriceTooltip,
  type PriceTooltipProps,
} from 'waldur-marketplace';

import { isAccountingMode } from '@/invoices/accountingMode';

/** The shared tooltip, which says prices exclude VAT in accounting mode. */
export const PriceTooltip: FC<Omit<PriceTooltipProps, 'vatExcluded'>> = (
  props,
) => <SharedPriceTooltip {...props} vatExcluded={isAccountingMode()} />;
