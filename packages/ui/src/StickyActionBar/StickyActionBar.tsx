import { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../cn';

export interface StickyActionBarProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> {
  /** At the start: a back button, an icon and a summary. */
  start?: ReactNode;
  /** In the middle, taking the free space: a step counter, a total, a
   * `BusyIndicator`. */
  status?: ReactNode;
  /** At the end: the buttons. */
  actions: ReactNode;
}

/**
 * A bar of actions that sticks to the bottom of the scrolling page while a
 * long form or plan scrolls under it: a card surface with a top rule, the
 * `start`, `status` and `actions` slots in a row that wraps on a narrow
 * screen (the actions then take a line of their own, still at the end).
 */
export const StickyActionBar = ({
  start,
  status,
  actions,
  className,
  ...props
}: StickyActionBarProps) => (
  <div
    data-slot="sticky-action-bar"
    className={cn(
      // Edge to edge: out over the page's side padding (15px, 32px from
      // lg), with the same padding inside so its content lines up with the
      // page's.
      'sticky bottom-0 z-10 -mx-[15px] flex flex-wrap items-center gap-3 border-t border-secondary bg-card px-[15px] py-3 lg:-mx-[32px] lg:px-[32px]',
      className,
    )}
    {...props}
  >
    {Boolean(start) && (
      <div className="flex min-w-0 flex-wrap items-center gap-2">{start}</div>
    )}
    {Boolean(status) && (
      // flex-1, not grow: it shares the row with the actions and wraps its
      // own text, rather than pushing them onto a line of their own.
      <div className="min-w-0 flex-1 text-sm text-quaternary">{status}</div>
    )}
    {/* Every action as wide as the widest one, so the buttons match. */}
    <div className="ms-auto grid auto-cols-fr grid-flow-col items-center gap-2">
      {actions}
    </div>
  </div>
);
