import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { cn, HelpIcon, WarningTip } from 'waldur-ui';

export interface PriceTooltipProps {
  /** The prices beside it come without VAT, which the tooltip says. */
  vatExcluded?: boolean;
  estimated?: boolean;
  size?: number;
  /** A grey help icon, where the orange one would read as a problem. */
  muted?: boolean;
}

export const PriceTooltip: FC<PriceTooltipProps> = ({
  vatExcluded,
  estimated,
  size = 15,
  muted,
}) => {
  const Icon = muted ? HelpIcon : WarningTip;
  const parts = [];
  if (vatExcluded) {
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
