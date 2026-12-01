import { forwardRef, ReactNode } from 'react';

import { Badge, BadgeProps, BadgeVariant } from '../Badge';

export interface StatusBadgeEntry {
  variant: BadgeVariant;
  /** Already translated. */
  label: string;
  icon?: ReactNode;
}

/** Each status the backend sends, and how it is drawn. */
export type StatusBadgeMap = Readonly<Record<string, StatusBadgeEntry>>;

export interface StatusBadgeProps extends Omit<
  BadgeProps,
  'variant' | 'children' | 'leftIcon'
> {
  /** The raw status; nothing is drawn for none. */
  status: string | null | undefined;
  /**
   * The statuses. Pass a function when the labels are translated, so they
   * are read at render, in the current language: a map built once at import
   * time keeps the language it was built in.
   */
  map: StatusBadgeMap | (() => StatusBadgeMap);
  /** The variant of a status the map does not know, which shows its raw
   * value. `neutral` by default. */
  fallback?: BadgeVariant;
}

/**
 * A status as a badge, looked up in a map of variant, label and icon. A
 * status the map does not know is drawn as it is, in the `fallback` variant,
 * so a new backend state shows up rather than vanishing. `data-status`
 * carries the raw value for tests and styling.
 */
export const StatusBadge = forwardRef<HTMLElement, StatusBadgeProps>(
  ({ status, map, fallback = 'neutral', ...props }, ref) => {
    if (status === null || status === undefined || status === '') return null;
    const entries = typeof map === 'function' ? map() : map;
    const entry = Object.prototype.hasOwnProperty.call(entries, status)
      ? entries[status]
      : undefined;
    return (
      <Badge
        ref={ref}
        data-status={status}
        {...props}
        variant={entry?.variant ?? fallback}
        leftIcon={entry?.icon}
      >
        {entry?.label ?? status}
      </Badge>
    );
  },
);
StatusBadge.displayName = 'StatusBadge';

/**
 * A StatusBadge bound to one map: `const OfferingStateBadge =
 * createStatusBadge(() => ({ active: { variant: 'success', label:
 * translate('Active') }, … }))`, then `<OfferingStateBadge status={…} />`.
 */
export const createStatusBadge = (
  map: StatusBadgeProps['map'],
  defaults: Pick<StatusBadgeProps, 'fallback'> = {},
) => {
  const Bound = forwardRef<HTMLElement, Omit<StatusBadgeProps, 'map'>>(
    (props, ref) => (
      <StatusBadge ref={ref} map={map} {...defaults} {...props} />
    ),
  );
  Bound.displayName = 'BoundStatusBadge';
  return Bound;
};
