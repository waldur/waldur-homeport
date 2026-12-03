import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Progress } from 'waldur-ui';

export interface UsageMeterProps {
  used: number;
  limit: number;
  /** "€18.40", "8 GB": how both figures read. Plain numbers otherwise. */
  format?: (value: number) => ReactNode;
  /** What is measured, for assistive tech: the bar's label. */
  label: string;
  /** Under the bar, muted: when the limit starts again. */
  caption?: string;
}

/** How full, 0 to 100. */
const usageShare = (used: number, limit: number) =>
  limit > 0 ? Math.min(100, (used / limit) * 100) : 0;

/** Amber past 75%, red past 90%: the portal's meter thresholds. */
const usageVariant = (share: number) =>
  share > 90 ? 'danger' : share > 75 ? 'warning' : 'primary';

const defaultFormat = (value: number) => String(value);

/** "18.40 / 50.00", with "out of" for a screen reader instead of the slash. */
const UsageFigures = ({
  used,
  limit,
  format,
}: Pick<UsageMeterProps, 'used' | 'limit'> & {
  format: (value: number) => ReactNode;
}) => (
  <>
    <span className="font-medium text-primary">{format(used) ?? used}</span>
    <span className="text-quaternary" aria-hidden="true">
      {' '}
      /{' '}
    </span>
    <span className="sr-only"> {translate('out of')} </span>
    <span className="text-secondary">{format(limit) ?? limit}</span>
  </>
);

/**
 * How much of a limit is used, as the portal draws a meter (propVal.meter):
 * "€18.40 / €50.00" over a bar that turns amber past 75% and red past 90%.
 */
export const UsageMeter = ({
  used,
  limit,
  format = defaultFormat,
  label,
  caption,
}: UsageMeterProps) => {
  const share = usageShare(used, limit);
  return (
    <div className="flex flex-col gap-1 w-full max-w-xs">
      <div className="flex items-center justify-between text-sm tabular-nums">
        <span>
          <UsageFigures used={used} limit={limit} format={format} />
        </span>
      </div>
      <Progress
        value={share}
        size="xs"
        variant={usageVariant(share)}
        label={label}
        caption={caption}
      />
    </div>
  );
};

/**
 * The same meter on one line, as the portal's inline meter (propVal.meter,
 * display "inline"): a short bar, then "€18.40 / €50.00". For a table cell.
 */
export const UsageInline = ({
  used,
  limit,
  format = defaultFormat,
  label,
}: Omit<UsageMeterProps, 'caption'>) => {
  const share = usageShare(used, limit);
  return (
    <div className="flex items-center gap-2 tabular-nums">
      <div className="w-16 shrink-0">
        <Progress
          value={share}
          size="xs"
          variant={usageVariant(share)}
          label={label}
        />
      </div>
      <span className="text-sm whitespace-nowrap">
        <UsageFigures used={used} limit={limit} format={format} />
      </span>
    </div>
  );
};
