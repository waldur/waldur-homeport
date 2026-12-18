import { ReactNode, useId } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { AppLink } from '../AppLink';
import { Card, CardContent, CardFooter } from '../Card';
import { cn } from '../cn';
import { IconSquare } from '../IconSquare';
import { Tooltip } from '../Tooltip';

export type StatCardTone = 'success' | 'warning' | 'danger';

/** Where the figure's list lives: the whole tile links to it. */
export interface StatCardLink {
  /** What the app's router navigates by: a UI-Router state, a path. */
  to: string;
  params?: object;
  /** What the tile opens, in its tooltip; "View all" by default. */
  label?: string;
}

const TONE_CLASSES: Record<StatCardTone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

/**
 * The one tile for a single figure: a label, the value under it and an
 * optional footer row. Every KPI row in HomePort draws it, directly or
 * through `StatCardGrid`, which lays a row of them out.
 *
 * The tile fills its grid cell (`h-full`) and the value grows, so footers
 * line up along the bottom of a row whose tiles have different content.
 *
 * A tile with `link` opens the list behind the figure wherever it is
 * clicked; give a `HelpIcon` in it `relative` so it stays above the link.
 *
 * The figure carries `data-testid="stat-card-value"`, so a test can read a
 * row of figures in order.
 *
 * Not for a figure with a chart under it (`WidgetCard`), nor for label/value
 * pairs about one object (`PropertyCard`).
 */
export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  /** A glyph in the top-right corner, naming what the figure measures. */
  icon?: ReactNode;
  /**
   * The design's metric item badge: an outline pill on the value's row, at
   * its right end.
   */
  badge?: ReactNode;
  /**
   * The design's metric item action row ("View report"): a text button at
   * the right of a ruled footer. Use it instead of `link` when the way on
   * should be visible; the two are not combined.
   */
  action?: ReactNode;
  /**
   * The row under the value: a delta badge, a comparison, a caption.
   * Plain text in it is tertiary and medium; a Badge keeps its colours.
   */
  footer?: ReactNode;
  /**
   * The list behind the figure. The whole tile links to it, through the
   * app's `LinkProvider` (a plain href without one), with `label` in a hover
   * tooltip and named after the tile for screen readers: "View all
   * Organizations".
   */
  link?: StatCardLink;
  /**
   * What the tile does when clicked, for one that does not just open a
   * page (presets the list's filters first, opens a dialog). The whole tile
   * is the button; use `link` when it only opens a page.
   */
  onClick?: () => void;
  /**
   * Colours the value when the figure itself is a verdict (no alerts, over
   * budget). Colour is never the only signal: say it in the label, the
   * footer or an icon in the value too.
   */
  tone?: StatCardTone;
  /**
   * `sm` is the compact tile for dense grids of figures (five or six to a
   * row, often inside another card): an 18px value that wraps rather than
   * overflowing, and a 12px label and footer.
   */
  size?: 'md' | 'sm';
  /**
   * `horizontal` is one row: the icon in a square on the left, the label,
   * and the value at the right end. For a short row of counts, each opening
   * its list; it shows no badge, footer or action.
   */
  layout?: 'vertical' | 'horizontal';
  className?: string;
}

export const StatCard = ({
  label,
  value,
  icon,
  badge,
  action,
  footer,
  link,
  onClick,
  tone,
  size = 'md',
  layout = 'vertical',
  className,
}: StatCardProps) => {
  const id = useId();
  const labelId = `${id}-label`;
  const linkId = `${id}-link`;
  return (
    <Card
      bordered
      className={cn(
        'relative flex h-full flex-col',
        // The clickable card's hover, pressed and keyboard-focus states,
        // driven by the overlay link.
        (link || onClick) &&
          'has-[>span>*:hover]:!border-brand has-[>span>*:hover]:!shadow-none has-[>span>*:active]:!border-transparent has-[>span>*:active]:outline-2 has-[>span>*:active]:outline-solid has-[>span>*:active]:outline-brand has-[>span>*:active]:-outline-offset-2 has-[>span>*:focus-visible]:outline-(length:--focus-ring-width) has-[>span>*:focus-visible]:outline-solid has-[>span>*:focus-visible]:outline-(color:--focus-ring-color) has-[>span>*:focus-visible]:outline-offset-(--focus-ring-offset)',
        className,
      )}
    >
      {link && (
        // Laid over the whole tile, so the card opens the list wherever it
        // is clicked, with what it opens named on hover; a HelpIcon in the
        // label sits above it (`relative`).
        <Tooltip
          label={link.label ?? translate('View all')}
          className="absolute inset-0"
        >
          <span>
            <AppLink
              to={link.to}
              params={link.params}
              id={linkId}
              aria-labelledby={`${linkId} ${labelId}`}
              className="absolute inset-0 rounded-[inherit] outline-none"
            >
              <span className="sr-only">
                {link.label ?? translate('View all')}
              </span>
            </AppLink>
          </span>
        </Tooltip>
      )}
      {!link && onClick && (
        // The same overlay as a button, for a tile that acts in place.
        <span>
          <button
            type="button"
            aria-labelledby={labelId}
            onClick={onClick}
            className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none"
          />
        </span>
      )}
      {layout === 'horizontal' ? (
        <CardContent className="flex grow items-center gap-4 py-5">
          {icon ? <IconSquare className="shrink-0">{icon}</IconSquare> : null}
          <div id={labelId} className="grow text-sm font-medium text-tertiary">
            {label}
          </div>
          <div
            data-testid="stat-card-value"
            className={cn(
              'shrink-0 text-3xl font-bold',
              tone ? TONE_CLASSES[tone] : 'text-primary',
            )}
          >
            {value}
          </div>
        </CardContent>
      ) : (
        <CardContent
          className={cn(
            'flex grow flex-col',
            size === 'sm' ? 'min-w-0 p-[1rem]' : 'py-4',
          )}
        >
          <div className="flex items-start justify-between gap-1.5">
            <div
              id={labelId}
              // The design's metric item: the title semibold, tertiary.
              className={cn(
                'font-semibold text-tertiary',
                size === 'sm' ? 'text-xs' : 'text-sm',
              )}
            >
              {label}
            </div>
            {icon}
          </div>
          {/* Grows so the footer lines up along the row's bottom; the value
            stays at the top, the badge centred on it. */}
          <div
            className={cn(
              'flex grow items-start justify-between gap-3',
              size === 'sm' ? 'mt-[0.25rem]' : 'mt-2.5',
            )}
          >
            <div
              data-testid="stat-card-value"
              className={cn(
                'min-w-0',
                tone ? TONE_CLASSES[tone] : 'text-primary',
                size === 'sm'
                  ? 'text-lg font-semibold break-words'
                  : 'text-3xl font-bold',
              )}
            >
              {value}
            </div>
            {badge ? (
              <div
                className={cn(
                  'flex shrink-0 items-center',
                  // The value's line height, so the badge sits on its middle.
                  size === 'sm' ? 'h-7' : 'h-9',
                )}
              >
                {badge}
              </div>
            ) : null}
          </div>
          {footer && (
            <div
              className={cn(
                // The design's metric item: medium, tertiary, under the value.
                'flex flex-wrap items-center gap-1.5 font-medium text-tertiary',
                size === 'sm' ? 'mt-[0.25rem] text-xs' : 'mt-1.5 text-sm',
              )}
            >
              {footer}
            </div>
          )}
        </CardContent>
      )}
      {action && layout === 'vertical' ? (
        <CardFooter className="flex justify-end py-3">{action}</CardFooter>
      ) : null}
    </Card>
  );
};
