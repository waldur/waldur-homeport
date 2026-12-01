import { ArrowRightIcon } from '@phosphor-icons/react';
import { ReactNode } from 'react';

import { Badge } from '../Badge';
import { cn } from '../cn';

/** The minus sign, not the hyphen a plain negative number is written with. */
const MINUS = '−';

export interface DeltaValueProps {
  /** The change: positive, negative or zero. Nothing is drawn for NaN. */
  value: number;
  /** Formats the size of the change, without a sign: a currency, a count,
   * a percentage, in the UI's language. */
  format(abs: number): string;
  /** Higher is worse (a cost, a downtime): a rise is red and a fall green.
   * By default a rise is green. */
  invert?: boolean;
  /** `text` (default): coloured text. `badge`: a success, danger or neutral
   * badge. */
  as?: 'text' | 'badge';
  /** The badge's size, to match the badges beside it (`as="badge"`). */
  size?: 'sm' | 'lg';
  className?: string;
}

const direction = (value: number) =>
  value > 0 ? 'up' : value < 0 ? 'down' : 'none';

/**
 * A signed difference: "+€203.00", "−€1,202.64" (a real minus sign), and no
 * sign for no change. A good change is green, a bad one red and none
 * neutral; which way is good is `invert`. The sign says the direction too,
 * so the colour is never the only signal.
 */
export const DeltaValue = ({
  value,
  format,
  invert,
  as = 'text',
  size,
  className,
}: DeltaValueProps) => {
  if (!Number.isFinite(value)) return null;
  const magnitude = format(Math.abs(value));
  // A change too small to show ("€0.00" from 0.004, or float noise) is no
  // change: no sign and no colour, as the text says.
  const dir = magnitude === format(0) ? 'none' : direction(value);
  const sign = dir === 'up' ? '+' : dir === 'down' ? MINUS : '';
  const text = `${sign}${magnitude}`;
  const good = dir !== 'none' && (dir === 'up') !== Boolean(invert);
  const common = {
    'data-slot': 'delta-value',
    'data-direction': dir,
  };
  if (as === 'badge') {
    return (
      <Badge
        {...common}
        variant={dir === 'none' ? 'neutral' : good ? 'success' : 'danger'}
        size={size}
        className={className}
      >
        {text}
      </Badge>
    );
  }
  return (
    <span
      {...common}
      className={cn(
        'whitespace-nowrap',
        dir === 'none'
          ? 'text-tertiary'
          : good
            ? 'text-success'
            : 'text-danger',
        className,
      )}
    >
      {text}
    </span>
  );
};

export interface ChangeValueProps {
  /** The value before. */
  from: ReactNode;
  /** The value after. */
  to: ReactNode;
  /** Read by screen readers in place of the arrow, already translated
   * ("to", "changes to"). */
  arrowLabel: string;
  /** After the new value: a `DeltaValue`, a pending-change hint. */
  delta?: ReactNode;
  className?: string;
}

/**
 * A value changing: the old one muted, an arrow, the new one, and an
 * optional delta after it. "€10.00 → €20.00 +€10.00".
 */
export const ChangeValue = ({
  from,
  to,
  arrowLabel,
  delta,
  className,
}: ChangeValueProps) => (
  <span
    data-slot="change-value"
    className={cn('inline-flex flex-wrap items-center gap-1.5', className)}
  >
    <span className="text-quaternary">{from}</span>
    <ArrowRightIcon
      size={14}
      weight="bold"
      aria-hidden
      className="shrink-0 text-quaternary"
    />
    <span className="sr-only">{arrowLabel}</span>
    <span>{to}</span>
    {delta}
  </span>
);
