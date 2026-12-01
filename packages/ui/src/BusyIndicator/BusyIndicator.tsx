import { useEffect, useState } from 'react';

import { cn } from '../cn';
import { LoadingSpinner } from '../LoadingSpinner';

export interface BusyIndicatorProps {
  /** Whether the work is going on. */
  active: boolean;
  /** What is going on, already translated: "Recalculating…". */
  label: string;
  /**
   * Keep the indicator's space while idle (it turns invisible), so the row
   * it sits in does not move when it comes and goes. Off by default: idle,
   * it takes no space.
   */
  reserveSpace?: boolean;
  className?: string;
  'data-testid'?: string;
}

/**
 * A spinner and a short label while background work runs (a figure being
 * recalculated, a chart updating), announced politely to screen readers.
 * The announcement comes from a live region that is always in the page and
 * gets the label only while active (and only after it is mounted), so it is
 * read when the work starts; the
 * visible spinner and label are hidden from screen readers, which would
 * otherwise read the label twice.
 */
export const BusyIndicator = ({
  active,
  label,
  reserveSpace,
  className,
  'data-testid': testId,
}: BusyIndicatorProps) => {
  // Screen readers announce a change to a live region that is already in the
  // page, not one that arrives holding its text. So the region mounts empty
  // and takes the label a moment later, even when the indicator is first
  // rendered already active.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      {(active || reserveSpace) && (
        <span
          aria-hidden
          data-slot="busy-indicator"
          data-state={active ? 'active' : 'idle'}
          data-testid={testId}
          className={cn(
            'inline-flex items-center gap-1 text-sm text-tertiary',
            !active && 'invisible',
            className,
          )}
        >
          <LoadingSpinner role="presentation" className="shrink-0" />
          <span>{label}</span>
        </span>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {ready && active ? label : ''}
      </span>
    </>
  );
};
