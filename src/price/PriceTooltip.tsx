import { FC } from 'react';

import { cn, HelpIcon, WarningTip } from 'waldur-ui';

import { translate } from '@/i18n';
import { isAccountingMode } from '@/invoices/accountingMode';

interface PriceTooltipProps {
  estimated?: boolean;
  size?: number;
  /** A grey help icon, where the orange one would read as a problem. */
  muted?: boolean;
}

export const PriceTooltip: FC<PriceTooltipProps> = ({
  estimated,
  size = 15,
  muted,
}) => {
  const Icon = muted ? HelpIcon : WarningTip;
  // VAT is not included only when accounting mode is activated
  const parts = [];
  if (isAccountingMode()) {
    parts.push(translate('VAT is not included.'));
  }

  if (estimated) {
    parts.push(translate('Price is estimated.'));
  }

  const message = parts.join(' ');

  if (!message) {
    return null;
  }

  return (
    <span className={cn('ms-1 print:hidden', muted && 'flex')}>
      <Icon label={message} size={size} />
    </span>
  );
};
